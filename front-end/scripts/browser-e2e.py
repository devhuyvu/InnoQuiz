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
        edited_title = broadcast_title + " đã sửa"
        admin.get_by_role("button", name="Sửa thông báo: " + broadcast_title).click()
        edit_dialog = admin.get_by_role("dialog", name="Sửa thông báo đã gửi")
        edit_dialog.get_by_label("Tiêu đề sửa").fill(edited_title)
        edit_dialog.get_by_label("Nội dung sửa").fill("Hệ thống đã hoạt động lại.")
        edit_dialog.get_by_role("button", name="Lưu thay đổi", exact=True).click()
        expect(edit_dialog).not_to_be_visible()
        expect(admin.get_by_text(edited_title, exact=True)).to_be_visible()

        page_bell = page.get_by_role("button", name=re.compile("^Thông báo"))
        page.keyboard.press("Escape")
        page_bell.click()
        expect(inbox.get_by_role("heading", name=edited_title)).to_be_visible()
        expect(inbox.get_by_text("Hệ thống đã hoạt động lại.", exact=True)).to_be_visible()
        expect(inbox.get_by_role("button", name="Đánh dấu đã đọc: " + edited_title)).to_have_count(0)
        inbox.get_by_role("button", name="Ẩn thông báo: " + edited_title).click()
        expect(inbox.get_by_role("heading", name=edited_title)).to_have_count(0)

        admin_bell = admin.get_by_role("button", name=re.compile("^Thông báo"))
        admin_bell.click()
        admin_inbox = admin.get_by_role("region", name="Danh sách thông báo")
        expect(admin_inbox.get_by_role("button", name="Đánh dấu đã đọc: " + edited_title)).to_be_visible()
        admin_bell.click()
        with browser.new_context(base_url=base, viewport={"width": 390, "height": 844}) as recipient_context:
            recipient = recipient_context.new_page()
            recipient.goto("/login")
            recipient.locator("#login-email").fill(ready["studentEmail"])
            recipient.locator("#login-password").fill(ready["password"])
            recipient.get_by_role("button", name="Đăng nhập", exact=True).click()
            recipient.wait_for_url(lambda url: "/login" not in url)
            recipient_bell = recipient.get_by_role("button", name=re.compile("^Thông báo"))
            recipient_bell.click()
            recipient_inbox = recipient.get_by_role("region", name="Danh sách thông báo")
            recipient_item = recipient_inbox.get_by_role("heading", name=edited_title)
            expect(recipient_item).to_be_visible()

            delete_trigger = admin.get_by_role("button", name="Xóa thông báo: " + edited_title)
            delete_trigger.click()
            delete_dialog = admin.get_by_role("dialog", name="Xóa thông báo toàn hệ thống")
            delete_dialog.get_by_role("button", name="Hủy", exact=True).click()
            expect(delete_trigger).to_be_visible()
            delete_trigger.click()
            delete_dialog.get_by_role("button", name="Xóa thông báo", exact=True).click()
            expect(admin.get_by_text("Đã xóa thông báo toàn hệ thống", exact=True)).to_be_visible()
            expect(delete_trigger).to_have_count(0)
            admin_bell.click()
            expect(admin_inbox.get_by_role("heading", name=edited_title)).to_have_count(0)

            recipient.keyboard.press("Escape")
            recipient_bell.click()
            expect(recipient_item).to_have_count(0)
        print("PASS broadcast send, edit, cancel deletion and confirmed system-wide removal")

        admin.goto("/admin/settings")
        news_switch = admin.get_by_role("switch", name="Tin tức học tập", exact=True)
        expect(news_switch).to_be_checked()
        news_switch.click()
        expect(news_switch).not_to_be_checked()
        expect(news_switch).to_be_enabled()
        admin.reload()
        expect(news_switch).not_to_be_checked()

        converter = admin.get_by_role("switch", name="Nhập PDF, Word", exact=True)
        converter_link = admin.locator('aside a[href="/converter"]')
        expect(converter_link).to_be_visible()
        converter.click()
        expect(converter_link).to_have_count(0)
        converter.click()
        expect(converter_link).to_be_visible()

        banner_title = "Lịch ôn tập kiểm thử " + uuid4().hex[:8]
        image = root / "front-end" / "src" / "assets" / "images" / "logo_quiz.png"
        admin.get_by_label("Tiêu đề", exact=True).fill(banner_title)
        admin.get_by_label("Nội dung banner", exact=True).fill("Thông báo dành cho sinh viên.")
        admin.get_by_label("Ảnh máy tính", exact=True).set_input_files(image)
        admin.get_by_label("Ảnh điện thoại", exact=True).set_input_files(image)
        admin.get_by_role("switch", name="Hiển thị banner trên màn này").click()
        admin.get_by_role("button", name="Lưu banner", exact=True).click()
        expect(admin.get_by_text("Đã lưu banner", exact=True)).to_be_visible()
        admin.reload()
        expect(admin.get_by_label("Tiêu đề", exact=True)).to_have_value(banner_title)

        with browser.new_context(base_url=base, viewport={"width": 390, "height": 844}) as visitor_context:
            visitor = visitor_context.new_page()
            visitor.goto("/")
            banner = visitor.get_by_role("complementary", name="Banner của trang")
            expect(banner.get_by_role("heading", name=banner_title)).to_be_visible()
            image_element = banner.locator("img")
            image_element.evaluate("(image) => image.decode()")
            assert "/mobile?" in image_element.evaluate("(image) => image.currentSrc")
            assert visitor.evaluate("document.documentElement.scrollWidth === window.innerWidth")
            visitor.set_viewport_size({"width": 1280, "height": 900})
            visitor.wait_for_function(
                "document.querySelector('aside[aria-label=\"Banner của trang\"] img')?.currentSrc.includes('/desktop?')"
            )
            updated_title = banner_title + " đã sửa"
            admin.get_by_label("Tiêu đề", exact=True).fill(updated_title)
            admin.get_by_role("button", name="Lưu thay đổi", exact=True).click()
            expect(admin.get_by_role("button", name="Lưu thay đổi", exact=True)).to_be_disabled()
            visitor.reload()
            expect(banner.get_by_role("heading", name=updated_title)).to_be_visible()
            expect(visitor.locator('img[src*="hubt-campus"]')).to_have_count(0)

            admin.get_by_role("switch", name="Hiển thị banner trên màn này").click()
            admin.get_by_role("button", name="Lưu thay đổi", exact=True).click()
            expect(admin.get_by_text("Đang ẩn.", exact=False)).to_be_visible()
            visitor.reload()
            expect(visitor.locator('img[src*="hubt-campus"]')).to_be_visible()
            expect(banner).to_have_count(0)
            visitor.goto("/news")
            expect(visitor.get_by_role("heading", name="Tính năng tạm ẩn")).to_be_visible()
            expect(banner).to_have_count(0)

        news_switch.click()
        expect(news_switch).to_be_checked()
        print("PASS admin banner publication, editing, hiding and responsive fallback")

    assert not errors, errors

    if ready.get("socialFixtures"):
        social_context = browser.new_context(base_url=base, viewport={"width": 1280, "height": 900})
        social = social_context.new_page()
        google_scenario = "google"

        def test_provider_callback(route):
            query = parse_qs(urlsplit(route.request.url).query)
            redirect = query["redirect_uri"][0]
            assert redirect.startswith(base + "/auth/social/")
            if urlsplit(route.request.url).hostname == "accounts.google.com":
                assert query["client_id"] == ["quizhub-google-test.invalid"]
                code = google_scenario + "." + query["nonce"][0] + "." + query["code_challenge"][0]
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
        social.locator('button[aria-label="Đăng xuất"][title="Đăng xuất"]').click()
        social.set_viewport_size({"width": 390, "height": 844})
        social.goto("/register")
        signup_button = social.get_by_role("button", name="Đăng ký bằng Google", exact=True)
        expect(signup_button).to_be_visible()
        expect(signup_button.locator("img")).to_have_attribute("width", "18")
        assert social.evaluate("document.documentElement.scrollWidth === window.innerWidth")
        google_scenario = "browser"
        signup_button.click()
        expect(social.get_by_role("heading", name="Hoàn tất đăng ký bằng Google")).to_be_visible()
        expect(social.get_by_text("innoquiz-qa-browser@gmail.com", exact=True)).to_be_visible()
        expect(social.locator("input[type=password]")).to_have_count(0)
        social.locator("#fullname").fill("Sinh viên kiểm thử")
        social.locator("#studentCode").fill("1234567899")
        social.get_by_role("combobox", name="Ngành đào tạo").click()
        social.get_by_role("option", name=re.compile("Ngành kiểm thử Google")).click()
        social.locator("#cohort").select_option(label="Khóa K30")
        social.get_by_role("combobox", name="Mã lớp học phần").click()
        social.get_by_role("option", name=re.compile("Lớp kiểm thử Google")).click()
        social.locator("#accept-terms").check()
        social.locator("#consent-account").check()
        social.get_by_role("button", name="Tạo tài khoản sinh viên").click()
        expect(social).to_have_url(base + "/")
        social.set_viewport_size({"width": 1280, "height": 900})
        social.goto("/profile")
        expect(social.locator('button[aria-label="Đăng xuất"][title="Đăng xuất"]')).to_be_visible()
        social.locator('button[aria-label="Đăng xuất"][title="Đăng xuất"]').click()
        social.goto("/login")
        social.get_by_role("button", name="Đăng nhập bằng Google", exact=True).click()
        expect(social).to_have_url(base + "/")
        print("PASS Google registration on mobile with no Quiz-Hub password, then Google sign-in")
        social_context.close()

    browser.close()
