import json
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


ready = json.loads(Path(os.environ["E2E_READY_FILE"]).read_text(encoding="utf-8"))
base = os.environ.get("E2E_WEB_URL", "http://127.0.0.1:5189")


def own_save(response):
    return response.request.method == "POST" and "/exam-sessions/" in response.url and response.url.endswith("/answers")


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel=os.environ.get("E2E_BROWSER", "chrome"))
    page = browser.new_page(base_url=base, viewport={"width": 1440, "height": 900})
    page.goto("/login")
    page.locator("#login-email").fill(ready["studentEmail"])
    page.locator("#login-password").fill(ready["password"])
    page.get_by_role("button", name="Đăng nhập", exact=True).click()
    page.wait_for_url(lambda url: "/login" not in url)
    page.goto(f"/quiz/{ready['quizId']}?mode=PRACTICE")
    page.get_by_role("button", name="Tùy chỉnh cấu hình").click()
    page.get_by_label("Tự chuyển câu", exact=True).select_option("1")
    page.get_by_role("button", name="Bắt đầu ngay", exact=True).click()
    page.wait_for_url(re.compile("/take/"))

    delay = page.get_by_label("Tự chuyển câu", exact=True)
    expect(delay).to_have_value("1")
    first_question = page.get_by_text("Câu 1 / 2", exact=True)
    next_question = page.get_by_text("Câu 2 / 2", exact=True)
    expect(first_question).to_be_visible()
    responses = []
    pending = []

    def hold_first_save(route):
        if route.request.method == "POST" and not pending:
            pending.append(route)
        else:
            route.continue_()

    page.on("response", lambda response: responses.append(response) if own_save(response) else None)
    page.route(re.compile(r"/v1/exam-sessions/[^/]+/answers$"), hold_first_save)
    wrong = page.get_by_role("button", name=re.compile(r"\bWrong answer\b"))
    correct = page.get_by_role("button", name=re.compile(r"\bCorrect answer\b"))

    wrong.click()
    expect(page.get_by_role("status").filter(has_text="Chưa đúng")).to_be_visible(timeout=800)
    expect(wrong).to_have_attribute("aria-pressed", "true")
    correct.click()
    expect(page.get_by_role("status").filter(has_text="Chính xác")).to_be_visible(timeout=800)
    expect(next_question).to_be_visible(timeout=3000)
    assert len(pending) == 1 and not responses, "Feedback and navigation should precede any save response"
    first_answer_id = pending[0].request.post_data_json["answerId"]
    with page.expect_response(lambda response: own_save(response) and response.request.post_data_json["answerId"] != first_answer_id) as saved:
        pending[0].continue_()
    assert saved.value.json()["data"]["isCorrect"] is True

    page.unroute(re.compile(r"/v1/exam-sessions/[^/]+/answers$"), hold_first_save)
    with page.expect_response(own_save):
        wrong.click()
    expect(page.get_by_role("status").filter(has_text="Chưa đúng")).to_be_visible()
    page.wait_for_timeout(1150)
    expect(next_question).to_be_visible()

    page.get_by_role("button", name="Câu trước", exact=True).click()
    expect(page.get_by_role("status").filter(has_text="Chính xác")).to_be_visible()
    wrong.click()
    page.get_by_role("button", name="Câu tiếp", exact=True).click()
    page.get_by_role("button", name="Câu trước", exact=True).click()
    page.wait_for_timeout(1150)
    expect(first_question).to_be_visible()

    delay.select_option("0")
    with page.expect_response(own_save):
        page.get_by_role("button", name="Làm lại câu này", exact=True).click()
    expect(page.get_by_role("button", name=re.compile(r"\bCorrect answer\b"))).to_have_attribute("aria-pressed", "false")

    page.set_viewport_size({"width": 390, "height": 844})
    page.reload()
    expect(delay).to_have_value("0")
    expect(first_question).to_be_visible()
    expect(correct).to_have_attribute("aria-pressed", "false")
    with page.expect_response(own_save):
        correct.click()
    expect(page.get_by_role("status").filter(has_text="Chính xác")).to_be_visible()
    page.wait_for_timeout(1150)
    expect(first_question).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")

    page.route(re.compile(r"/v1/exam-sessions/[^/]+/answers$"), lambda route: route.abort("failed"), times=1)
    wrong.click()
    expect(page.get_by_role("status").filter(has_text="Chưa đúng")).to_be_visible()
    alert = page.get_by_role("alert").filter(has_text="Chưa lưu được đáp án")
    expect(alert).to_be_visible()
    with page.expect_response(own_save):
        alert.get_by_role("button", name="Thử lưu lại").click()
    expect(alert).to_have_count(0)
    expect(wrong).to_have_attribute("aria-pressed", "true")
    print("PASS immediate feedback, serialized saves, timed and manual navigation, reset, retry and mobile")
    browser.close()
