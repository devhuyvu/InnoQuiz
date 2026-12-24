from pathlib import Path
import json
import os
import re
from uuid import uuid4
from urllib.parse import parse_qs, urlencode, urlsplit

from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[2]
ready = json.loads(Path(os.environ["E2E_READY_FILE"]).read_text(encoding="utf-8"))
base = os.environ.get("E2E_WEB_URL", "http://127.0.0.1:5173")
fixtures = root / "front-end" / "scripts" / "fixtures"
passage = "Our school library opens at seven every morning."
quiz_title = "E2E PDF reading " + uuid4().hex[:8]

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel=os.environ.get("E2E_BROWSER", "chrome"))
    context = browser.new_context(base_url=base, viewport={"width": 1440, "height": 900})
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(12000)

    def login(role, path="/login"):
        if page.url != base + path:
            page.goto(path)
        page.locator("#login-email").fill(ready[role + "Email"])
        password = ready["teacherPassword"] if role == "teacher" else ready["password"]
        page.locator("#login-password").fill(password)
        page.get_by_role("button", name="Đăng nhập", exact=True).click()
        page.wait_for_url(lambda url: "/login" not in url)

    def verify_brand():
        images = page.locator('img[src*="logo_quiz"]')
        expect(images.first).to_be_attached()
        assert images.evaluate_all(
            "(images) => images.some(image => image.complete && image.naturalWidth > 0)"
        )
        favicon = page.locator('link[rel="icon"]').get_attribute("href")
        assert favicon and "logo_quiz" in favicon and page.request.get(favicon).ok

    page.goto("/")
    expect(page.get_by_role("heading", name="Hôm nay bạn ôn gì?")).to_be_visible()
    verify_brand()
    page.get_by_role("searchbox", name="Tên môn học hoặc đề thi").fill("Tiếng Anh")
    page.get_by_role("button", name="Tìm đề", exact=True).click()
    expect(page.get_by_role("link", name="E2E English practice", exact=True)).to_be_visible()
    subjects = page.get_by_role("combobox", name="Tất cả môn học")
    expect(subjects).to_be_enabled()
    subjects.press("ArrowDown")
    search = page.get_by_role("combobox", name="Tìm môn học…", exact=True)
    search.fill("tieng anh")
    expect(page.get_by_role("option", name="Tiếng Anh", exact=True)).to_be_visible()
    search.press("Enter")
    expect(page).to_have_url(re.compile("categoryId="))
    print("PASS logo, subject search and keyboard filter")

    page.goto("/")
    home_search = page.get_by_role("search", name="Tra cứu kho đề")
    home_search.get_by_role("combobox", name="Môn học", exact=True).click()
    page.get_by_role("combobox", name="Tìm môn học…", exact=True).fill("tieng anh")
    page.get_by_role("option", name="Tiếng Anh", exact=True).click()
    home_search.get_by_role("button", name="Tìm đề", exact=True).click()
    expect(page).to_have_url(re.compile(r"/explore\?categoryId="))
    expect(page.get_by_role("link", name="E2E English practice", exact=True)).to_be_visible()
    print("PASS home subject filter reaches the existing quiz catalog")

    for width in [320, 390, 768, 1440]:
        page.set_viewport_size({"width": width, "height": 900})
        page.goto("/")
        expect(page.get_by_role("heading", name="Hôm nay bạn ôn gì?")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth === window.innerWidth")
    page.set_viewport_size({"width": 390, "height": 844})
    trigger = page.get_by_role("button", name="Mở thanh menu")
    trigger.click()
    close = page.get_by_role("button", name="Đóng thanh menu")
    expect(close).to_be_focused()
    close.press("Escape")
    expect(trigger).to_be_focused()
    page.get_by_role("button", name="Đổi giao diện Sáng / Tối").click()
    expect(page.locator("html")).to_have_class(re.compile("dark"))
    print("PASS responsive layout, dark mode and drawer focus")

    page.goto("/register")
    expect(page.locator("#accept-terms")).not_to_be_checked()
    expect(page.locator("#consent-account")).not_to_be_checked()
    verify_brand()
    page.goto("/privacy")
    page.get_by_role("link", name="Yêu cầu về dữ liệu", exact=True).click()
    expect(page.get_by_role("heading", name="Yêu cầu về dữ liệu cá nhân")).to_be_visible()
    page.locator("#fullName").fill("E2E Privacy Request")
    page.locator("#phone").fill("0900000000")
    page.locator("#note").fill("Tôi cần bản sao kết quả học tập.")
    page.get_by_role("button", name="Gửi yêu cầu").click()
    expect(page.locator('main [role="status"]')).to_contain_text("Đã gửi yêu cầu.")
    print("PASS registration choices and privacy request")

    page.set_viewport_size({"width": 1440, "height": 900})
    login("student", "/create-quiz")
    expect(page.get_by_role("heading", name="Tạo đề thi mới")).to_be_visible()
    page.goto("/admin")
    expect(page.get_by_role("heading", name="Bạn không có quyền truy cập")).to_be_visible()

    page.goto("/converter")
    file_input = page.locator("input[accept*='.pdf']")
    file_input.set_input_files(fixtures / "prose.pdf")
    expect(page.get_by_text("Chưa tìm thấy câu hỏi", exact=True)).to_be_visible()
    expect(page.locator("#exam-source")).to_have_value(re.compile("A river runs through the village"))
    expect(page.get_by_role("button", name="Đưa vào Tạo đề thi")).to_have_count(0)

    file_input.set_input_files(fixtures / "colored-answers.pdf")
    expect(page.get_by_text("1 phần · 9 câu hỏi", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name=re.compile("Paris.*Tô vàng trong PDF"))).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_role("button", name=re.compile("Parrot.*Đánh dấu đỏ trong PDF"))).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_role("button", name=re.compile("The first choice.*Tô vàng trong PDF"))).to_have_attribute("aria-pressed", "false")
    expect(page.get_by_role("button", name=re.compile("The second choice.*Đánh dấu đỏ trong PDF"))).to_have_attribute("aria-pressed", "false")

    page.get_by_role("button", name="Chuyển đổi văn bản", exact=True).click()
    expect(page.get_by_role("button", name=re.compile("Paris.*Tô vàng trong PDF"))).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_role("button", name=re.compile("Parrot.*Đánh dấu đỏ trong PDF"))).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_role("button", name=re.compile("The first choice.*Tô vàng trong PDF"))).to_have_attribute("aria-pressed", "false")

    file_input.set_input_files(fixtures / "inline-keys-shared-images.pdf")
    expect(page.get_by_text("2 phần · 5 câu hỏi", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name=re.compile("Khối điều khiển.*Đáp án ghi trong tài liệu"))).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_role("button", name=re.compile("Câu thứ hai.*Đáp án ghi trong tài liệu"))).to_have_attribute("aria-pressed", "true")
    expect(page.get_by_role("img", name="Hình minh họa của câu hỏi")).to_have_count(4)

    file_input.set_input_files(fixtures / "reading.pdf")
    expect(page.get_by_text("1 phần · 3 câu hỏi", exact=True)).to_be_visible()
    expect(page.locator("main p").filter(has_text=passage)).to_have_count(2)
    expect(page.get_by_text("How many days are in a week?", exact=True)).to_be_visible()
    page.get_by_role("button", name="Đưa vào Tạo đề thi").click()
    page.wait_for_url(re.compile("/create-quiz"))
    page.get_by_placeholder("Ví dụ: Lập trình React cơ bản và Hooks").fill(quiz_title)
    page.get_by_role("combobox", name="Danh mục đề thi").click()
    page.get_by_role("option", name=re.compile("Tiếng Anh")).click()
    expect(page.get_by_placeholder("Nhập câu hỏi số 2...")).to_have_value(re.compile(passage))
    with page.expect_response(lambda response: response.url.endswith("/v1/quizzes") and response.request.method == "POST") as draft_response:
        page.get_by_role("button", name="Lưu nháp", exact=True).click()
    assert draft_response.value.ok, draft_response.value.text()
    quiz_id = draft_response.value.json()["data"]["id"]
    page.goto(f"/quizzes/{quiz_id}/edit")
    expect(page.get_by_placeholder("Nhập câu hỏi số 1...")).to_have_value(re.compile(passage))
    page.get_by_role("button", name="Xuất bản", exact=True).click()
    page.wait_for_url(re.compile("/my-quizzes"))
    print("PASS prose-only PDF, reading PDF, draft persistence and publication")

    page.locator('button[aria-label="Đăng xuất"][title="Đăng xuất"]').click()
    page.wait_for_url(base + "/login")
    login("teacher")
    page.goto("/explore?search=" + quiz_title.replace(" ", "+"))
    page.get_by_role("link", name=quiz_title, exact=True).click()
    expect(page.get_by_role("heading", name=quiz_title, exact=True)).to_be_visible()
    expect(page.get_by_role("link", name="Chỉnh sửa", exact=True)).to_have_count(0)
    token = page.evaluate("localStorage.getItem('accessToken')")
    response = page.request.put(
        f"http://127.0.0.1:{ready['port']}/v1/quizzes/{quiz_id}",
        headers={"Authorization": "Bearer " + token}, data={"title": "Attempted edit"},
    )
    assert response.status == 403, response.text()
    page.goto(f"/quiz/{quiz_id}?mode=PRACTICE")
    page.get_by_role("button", name="Bắt đầu với chế độ đã chọn").click()
    expect(page.get_by_text(passage, exact=False).first).to_be_visible()
    page.get_by_role("button", name=re.compile(r"\bSeven\b")).first.click()
    finish = page.get_by_role("button", name="Hoàn thành ôn tập", exact=True)
    finish.click()
    page.get_by_role("button", name="Nộp bài ngay", exact=True).click()
    page.wait_for_url(re.compile("/result/|/result$"))
    expect(page.get_by_text(passage, exact=False).first).to_be_visible()
    print("PASS author-only editing, reading passage, answer and result")

    with browser.new_context(base_url=base, viewport={"width": 1280, "height": 900}) as admin_context:
        admin = admin_context.new_page()
        admin.goto("/admin/notifications")
        admin.locator("#login-email").fill(ready["adminEmail"])
        admin.locator("#login-password").fill(ready["password"])
        admin.get_by_role("button", name="Đăng nhập", exact=True).click()
        admin.get_by_role("link", name="Thông báo hệ thống", exact=True).click()
        heading = admin.get_by_role("heading", name="Thông báo toàn hệ thống", exact=True)
        expect(heading).to_be_visible()
        broadcast_title = "Thông báo E2E " + uuid4().hex[:8]
        broadcast_body = "Bảo trì lúc 21:30.\nHệ thống hoạt động lại lúc 22:00."
        admin.locator("#broadcast-title").fill(broadcast_title)
        admin.locator("#broadcast-message").fill(broadcast_body)
        admin.get_by_role("button", name="Xem trước", exact=True).click()
        expect(admin.get_by_role("heading", name="Xem trước thông báo gửi toàn hệ thống")).to_be_focused()
        admin.get_by_role("button", name="Gửi toàn hệ thống", exact=True).click()
        expect(admin.get_by_text("Đã gửi thông báo", exact=True)).to_be_visible()
        expect(admin.get_by_text(broadcast_title, exact=True)).to_be_visible()

        page.goto("/explore")
        page.set_viewport_size({"width": 390, "height": 844})
        page.get_by_role("button", name=re.compile("^Thông báo")).click()
        inbox = page.get_by_role("region", name="Danh sách thông báo")
        expect(inbox.get_by_role("heading", name=broadcast_title)).to_be_visible()
        expect(inbox.get_by_text("Hệ thống hoạt động lại lúc 22:00.", exact=False)).to_be_visible()
        inbox.get_by_role("button", name="Đánh dấu đã đọc: " + broadcast_title).click()
        expect(inbox.get_by_role("button", name="Đánh dấu đã đọc: " + broadcast_title)).to_have_count(0)
        page.reload()
        page.get_by_role("button", name=re.compile("^Thông báo")).click()
        expect(inbox.get_by_role("heading", name=broadcast_title)).to_be_visible()
        expect(inbox.get_by_role("button", name="Đánh dấu đã đọc: " + broadcast_title)).to_have_count(0)
        inbox.get_by_role("button", name="Ẩn thông báo: " + broadcast_title).click()
        expect(inbox.get_by_role("heading", name=broadcast_title)).to_have_count(0)

        admin.get_by_role("button", name=re.compile("^Thông báo")).click()
        admin_inbox = admin.get_by_role("region", name="Danh sách thông báo")
        expect(admin_inbox.get_by_role("button", name="Đánh dấu đã đọc: " + broadcast_title)).to_be_visible()
        print("PASS admin broadcast, mobile recipient, persistent read and account-only dismissal")

    assert not errors, errors

    if ready.get("socialFixtures"):
        social_context = browser.new_context(base_url=base, viewport={"width": 1280, "height": 900})
        social = social_context.new_page()

        def test_provider_callback(route):
            query = parse_qs(urlsplit(route.request.url).query)
            redirect = query["redirect_uri"][0]
            assert redirect.startswith(base + "/auth/social/")
            if urlsplit(route.request.url).hostname == "accounts.google.com":
                assert query["client_id"] == ["quizhub-google-test.invalid"]
                code = "google." + query["nonce"][0] + "." + query["code_challenge"][0]
            else:
                assert query["client_id"] == ["123456789012345"]
                code = "facebook-test-code"
            route.fulfill(status=302, headers={"Location": redirect + "?" + urlencode({"code": code, "state": query["state"][0]})})

        social_context.route(re.compile(r"^https://(?:accounts\.google\.com/o/oauth2/v2/auth|www\.facebook\.com/v\d+\.\d+/dialog/oauth)\?"), test_provider_callback)
        social.goto("/login")
        social.locator("#login-email").fill(ready["studentEmail"])
        social.locator("#login-password").fill(ready["password"])
        social.get_by_role("button", name="Đăng nhập", exact=True).click()
        social.wait_for_url(lambda url: "/login" not in url)
        social.goto("/profile?tab=security")
        for provider in ["Google", "Facebook"]:
            social.get_by_role("button", name="Liên kết " + provider, exact=True).click()
            social.get_by_label("Mật khẩu Quiz-Hub").fill(ready["password"])
            social.get_by_role("button", name="Tiếp tục với " + provider).click()
            expect(social.get_by_role("button", name="Gỡ liên kết " + provider)).to_be_visible()
        for provider in ["Google", "Facebook"]:
            social.locator('button[aria-label="Đăng xuất"][title="Đăng xuất"]').click()
            social.goto("/login?redirect=%2Fpets")
            social.get_by_role("button", name="Đăng nhập bằng " + provider).click()
            expect(social).to_have_url(re.compile(r"/pets$"))
            expect(social.get_by_role("heading", name="Nhà của những người bạn")).to_be_visible()
        print("PASS Google and Facebook callback, account linkage and safe return path with test-only providers")
        social_context.close()

    browser.close()
