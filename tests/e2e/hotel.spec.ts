import { readFile } from "node:fs/promises";
import { expect, test, type Page, type Request, type Route } from "@playwright/test";
import { addDays, dayIn } from "../../src/lib/dates";

// One story, told in order: the superadmin opens a hotel, and the hotel runs its first day.
test.describe.configure({ mode: "serial" });
const PASSWORD = process.env.E2E_PASSWORD!, HOTEL = "/h/lake-hotel";
const today = dayIn("Africa/Addis_Ababa"), day = (n: number) => addDays(today, n);

let page: Page;
const problems: string[] = [];
const watch = (p: Page) => {
  p.on("pageerror", (e) => problems.push(`${p.url()}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && problems.push(`${p.url()}: ${m.text()}`));
};
test.beforeAll(async ({ browser }) => { page = await browser.newPage(); watch(page); });
test.afterEach(() => { expect(problems.splice(0)).toEqual([]); });

const signIn = async (p: Page, username: string) => {
  await p.goto("/login");
  await p.getByLabel("Username").fill(username);
  await p.getByLabel("Password").fill(PASSWORD);
  await p.getByRole("button", { name: "Sign In" }).click();
  await p.waitForURL((u) => u.pathname !== "/login");
};
const signOut = async (p: Page) => {
  await p.getByRole("button", { name: "Account" }).click();
  await p.getByRole("button", { name: "Signout" }).click();
  await p.waitForURL("**/login");
};
const win = (name: string) => page.getByRole("dialog", { name, exact: true }).last();
const button = (name: string) => page.getByRole("button", { name, exact: true });
const said = (text: string | RegExp) => expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();
const fill = async (w: string, values: Record<string, string>) => { for (const [k, v] of Object.entries(values)) await win(w).getByLabel(k, { exact: true }).fill(v); };
const submit = (w: string, name = "Submit") => win(w).getByRole("button", { name, exact: true }).click();
const row = (text: string) => page.getByRole("row").filter({ hasText: text });

test("a wrong password is refused", async () => {
  await page.goto(HOTEL + "/dashboard");
  await expect(page).toHaveURL(/login/);
  await page.getByLabel("Username").fill("superadmin");
  await page.getByLabel("Password").fill("not-the-password");
  await button("Sign In").click();
  await expect(page.getByText("Wrong username or password")).toBeVisible();
});

test("impatient clicks on Sign In count as one try", async ({ browser }) => {
  const slow = await browser.newPage();
  let tries = 0;
  slow.on("request", (r) => { if (r.method() === "POST") tries++; });
  await slow.route("**/online", async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue(); });
  await slow.goto("/login");
  await slow.getByLabel("Username").fill("impatient");
  await slow.getByLabel("Password").fill("wrong-password");
  await slow.locator("button[type=submit]").evaluate(async (b: HTMLButtonElement) => { for (let i = 0; i < 5; i++) { b.click(); await new Promise((ok) => setTimeout(ok, 60)); } });
  await expect(slow.getByText("Wrong username or password")).toBeVisible();
  expect(tries).toBe(1);
  await slow.close();
});

test("the superadmin adds a hotel, a role and a username", async () => {
  await signIn(page, "superadmin");
  await expect(page).toHaveURL(/admin\/hotels/);
  await button("Add Hotel").click();
  await fill("Add Hotel", { "Hotel Name": "Lake Hotel", City: "Hawassa", "Hotel Admin Name": "Hana Alemu", Password: PASSWORD });
  await expect(win("Add Hotel").getByLabel("Hotel ID")).toHaveValue("lake-hotel");
  await expect(win("Add Hotel").getByLabel("Username")).toHaveValue("hana.lake");
  await win("Add Hotel").getByLabel("Currency").selectOption("USD");
  await submit("Add Hotel");
  await said("Lake Hotel is added. hana.lake can sign in now");
  await expect(row("lake-hotel")).toContainText("USD");

  await page.getByRole("link", { name: "Roles" }).click();
  await button("Add Role").click();
  await win("Role").getByLabel("Role", { exact: true }).fill("Night Desk");
  await win("Role").getByLabel("Reservation: Edit").check();
  // View comes with it
  await expect(win("Role").getByLabel("Reservation: View")).toBeChecked();
  await submit("Role");
  await said("Night Desk: saved for every hotel");

  await page.getByRole("link", { name: "Usernames" }).click();
  await button("Add Username").click();
  await fill("Add Username", { Name: "Abel Kebede", Password: PASSWORD });
  await win("Add Username").getByLabel("Role").selectOption("Night Desk");
  await submit("Add Username");
  await said("abel.lake can sign in now");
  await expect(row("abel.lake")).toContainText("Night Desk");
  await page.getByRole("link", { name: "Logs" }).click();
  await expect(row("Add Hotel")).toBeVisible();
  await signOut(page);
});

test("the hotel admin adds rooms, and only looks at staff", async () => {
  await signIn(page, "hana.lake");
  await expect(page).toHaveURL(HOTEL + "/dashboard");
  await page.getByRole("link", { name: "Room Types" }).click();
  for (const [name, rate, rooms] of [["Single Room", "40", "101-104"], ["Double Room", "55.5", "201, 202"]]) {
    await button("Add Room Type").click();
    const w = page.getByRole("dialog").last();
    await w.getByLabel(/^Room Type/).fill(name);
    await w.getByLabel(/^Rate/).fill(rate);
    await w.getByLabel("Room No.").fill(rooms);
    await w.getByRole("button", { name: "Submit" }).click();
    await said(`${name}: saved`);
  }
  await page.getByRole("link", { name: "Staff" }).click();
  await expect(row("abel.lake")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Add|Edit|Delete|Disable|Reset Password)/ })).toHaveCount(0);
  await page.goto("/admin/usernames");
  await expect(page).toHaveURL(HOTEL + "/dashboard");
});

test("a guest arrives, buys something, pays and leaves", async () => {
  await page.getByRole("link", { name: "Stay View" }).click();
  await page.getByRole("button", { name: new RegExp(`^New Reservation, room 101`) }).first().click();
  const w = win("New Reservation");
  await expect(w.getByLabel("Room No:")).toHaveValue(/.+/);
  await w.getByLabel("Nights:").fill("2");
  await fill("New Reservation", { "Name:": "Sara Tesfaye", "Phone:": "0900555301" });
  await expect(w.getByText("80.00")).toBeVisible();
  await submit("New Reservation");
  await said("Reservation created");
  await win("Booking").getByRole("button", { name: "Check in" }).click();
  await said("Sara Tesfaye is checked in");

  await win("Booking").getByRole("button", { name: "Add Service" }).click();
  await win("Add Service").getByLabel("Qty").fill("2");
  await win("Add Service").getByLabel(/^Amount/).fill("5.25");
  await submit("Add Service");
  await expect(win("Booking").getByText("Amount : 90.5")).toBeVisible();

  await win("Booking").getByRole("button", { name: "Edit", exact: true }).click();
  await win("Edit booking").getByRole("button", { name: "Services" }).click();
  await win("Edit booking").getByLabel("Discount").fill("0.5");
  await win("Edit booking").getByRole("button", { name: "Apply" }).click();
  await said("Discount applied");
  await expect(win("Edit booking").getByText("USD 90.00")).toBeVisible();
  await win("Edit booking").getByRole("button", { name: "← Back" }).click();

  await win("Booking").getByRole("button", { name: "Exchange Room" }).click();
  await win("Exchange Room").getByLabel("Room No").selectOption({ label: "202 Double Room" });
  await submit("Exchange Room");
  await said("Moved to room 202");

  await win("Booking").getByRole("button", { name: "Add Payment" }).click();
  await win("Add Payment").getByLabel("Amount").fill("500");
  await submit("Add Payment");
  await expect(win("Add Payment").getByText("Amount is more than the balance")).toBeVisible();
  await win("Add Payment").getByLabel("Amount").fill("30");
  await submit("Add Payment");
  await said("Payment added, receipt 1");
  await expect(win("Booking").getByText("Balance : 60")).toBeVisible();

  await win("Booking").getByRole("button", { name: "Check out" }).click();
  await expect(win("Add Payment").getByLabel("Amount")).toHaveValue("60");
  await submit("Add Payment");
  await said("Sara Tesfaye is checked out");
  await win("Booking").getByRole("button", { name: "Invoice", exact: true }).click();
  await expect(win("Invoice")).toContainText("90.00");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a booking is edited, cancelled and stays in the logs", async () => {
  await page.getByRole("link", { name: "Reservation" }).click();
  await button("Create Reservation").click();
  await fill("New Reservation", { "Check-In Date:": day(3), "Check-Out Date:": day(5) });
  // typing a known name offers the guest
  await win("New Reservation").getByLabel("Name:", { exact: true }).fill("Sara");
  await expect(page.locator("#known-guests option")).toHaveCount(1);
  await win("New Reservation").getByLabel("Name:", { exact: true }).fill("Sara Tesfaye, 0900555301");
  await expect(win("New Reservation").getByLabel("Phone:")).toHaveValue("0900555301");
  await submit("New Reservation");
  await win("Booking").getByRole("button", { name: "Cancel booking" }).click();
  await fill("Cancel booking", { Comments: "Plans changed" });
  await submit("Cancel booking");
  await said("Booking marked Cancelled");
  await win("Booking").getByRole("button", { name: "Logs" }).click();
  await expect(page.getByRole("dialog").last()).toContainText("Plans changed");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.getByLabel("Cancelled bookings").check();
  await button("Submit").click();
  await expect(page).toHaveURL(/cancelled=1/);
  await expect(row("Sara Tesfaye")).toHaveCount(1);
});

test("Nights can be emptied and typed again, an empty Rate is refused, and a lost room is explained", async () => {
  await page.goto(HOTEL + "/reservation");
  await button("Create Reservation").click();
  const w = win("New Reservation"), nights = w.getByLabel("Nights:");
  await fill("New Reservation", { "Name:": "Typing Test", "Check-In Date:": day(20) });
  await nights.press("End");
  await nights.press("Backspace");
  await expect(nights).toHaveValue("");
  await submit("New Reservation");
  await expect(w.getByText("Enter Nights")).toBeVisible();
  await nights.pressSequentially("3");
  await expect(nights).toHaveValue("3");
  await expect(w.getByLabel("Check-Out Date:")).toHaveValue(day(23));
  await w.getByLabel("Room No:").selectOption("102");
  await w.getByLabel(/^Per day avg Rate/).fill("");
  await submit("New Reservation");
  await expect(w.getByText("Enter a rate")).toBeVisible();
  await w.getByLabel(/^Per day avg Rate/).fill("40");
  await submit("New Reservation");
  await said("Reservation created");

  // another guest has the same room just after, so a longer stay loses it
  await page.keyboard.press("Escape");
  await button("Create Reservation").click();
  await fill("New Reservation", { "Name:": "Next Guest", "Check-In Date:": day(23) });
  await expect(win("New Reservation").getByLabel("Room No:").locator("option", { hasText: "102" })).toHaveCount(1);
  await win("New Reservation").getByLabel("Room No:").selectOption("102");
  await submit("New Reservation");
  await win("Booking").getByRole("button", { name: "Edit", exact: true }).click();
  await win("Edit booking").getByLabel("Check-In Date:").fill(day(22));
  await expect(win("Edit booking").getByText("Room 102 is not free for these dates")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  // on a slow connection, rooms of the old type are not offered for the new one
  await button("Create Reservation").click();
  const slow = win("New Reservation"), list = slow.getByLabel("Room No:").locator("option");
  await expect.poll(() => list.count()).toBeGreaterThan(1);
  await page.route("**/reservation", async (r) => { await new Promise((ok) => setTimeout(ok, 700)); await r.continue(); });
  await slow.getByLabel("Room Type:").selectOption({ index: 1 });
  expect(await list.count()).toBe(1);
  await expect.poll(() => list.count()).toBeGreaterThan(1);
  await page.unrouteAll({ behavior: "wait" });
  await page.keyboard.press("Escape");
  // an address that somebody changed by hand opens the page as usual
  for (const url of ["/reservation?by=toString", "/analytics/trends?by=constructor", "/guests?q=%00", "/logs?folio=%00"]) expect((await page.goto(HOTEL + url))!.status(), url).toBe(200);
});

test("the Back button closes the windows of the page it leaves", async () => {
  await page.goto(HOTEL + "/dashboard");
  await page.getByRole("link", { name: "Reservation" }).click();
  await button("Create Reservation").click();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(button("Create Reservation")).toBeFocused();
  await button("Create Reservation").click();
  await page.goBack();
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("quick clicks and typing in the day picker", async () => {
  await page.goto(HOTEL + "/rooms-view");
  const date = page.getByLabel("Date", { exact: true }), next = page.getByLabel("Next day");
  await expect(date).toHaveValue(today);
  await next.evaluate((b: HTMLElement) => { b.click(); });
  await next.evaluate((b: HTMLElement) => { b.click(); });
  await next.evaluate((b: HTMLElement) => { b.click(); });
  await expect(date).toHaveValue(day(3));
  await expect(page).toHaveURL(new RegExp(day(3)));
  // the pages arrive late, while the rest of the date is still typed
  let late = 0;
  await page.route("**/rooms-view?*", async (r) => { await new Promise((ok) => setTimeout(ok, 100 + 60 * (late++ % 3))); await r.continue(); });
  await date.focus();
  await page.keyboard.type("02032027", { delay: 70 });
  await expect(date).toHaveValue("2027-02-03");
  await expect(page).toHaveURL(/2027-02-03/);
  await expect(date).toHaveValue("2027-02-03");
  await page.unrouteAll({ behavior: "wait" });
});

test("files: upload bookings, then Excel, PDF and Download", async () => {
  await page.goto(HOTEL + "/reservation");
  const csv = (room: string) => ({ name: "bookings.csv", mimeType: "text/csv", buffer: Buffer.from(`Customer Name,CheckIn,CheckOut,Category,Room No.,Rate\n"Bekele, Dawit",${today},${day(1)},Single Room,101,\nLiya Worku,${today},${day(2)},Double Room,${room},60\n`) });
  await page.getByLabel("Upload file").setInputFiles(csv("101"));
  await submit("Upload bookings.csv", "Upload");
  await expect(win("Upload bookings.csv").getByText("Row 3: Room 101 is not a Double Room")).toBeVisible();
  await submit("Upload bookings.csv", "Cancel");
  await expect(row("Bekele, Dawit")).toHaveCount(0);
  await page.getByLabel("Upload file").setInputFiles(csv("201"));
  await submit("Upload bookings.csv", "Upload");
  await said("2 bookings uploaded");
  await expect(row("Bekele, Dawit")).toBeVisible();

  const save = async (name: string) => {
    const [file] = await Promise.all([page.waitForEvent("download"), button(name).click()]);
    return { name: file.suggestedFilename(), data: await readFile(await file.path()) };
  };
  const excel = await save("Excel"), pdf = await save("PDF"), text = await save("Download");
  expect(excel.name).toMatch(/\.xlsx$/);
  expect(excel.data.subarray(0, 2).toString()).toBe("PK");
  expect(pdf.data.subarray(0, 5).toString()).toBe("%PDF-");
  expect(text.data.toString()).toContain('"Bekele, Dawit"');
});

test("expenses, deposits, out of order and a photo id", async () => {
  await page.getByRole("link", { name: "Expenses" }).click();
  await button("Add Expenses").click();
  await fill("Add Expenses", { Paid: "12.5", "Invoice No.": "INV-1" });
  await submit("Add Expenses");
  await said("Add Expenses: saved");
  await expect(row("INV-1")).toContainText("12.5");
  await button("Deposit").click();
  await fill("Deposit", { Name: "Tour Company", Amount: "100" });
  await submit("Deposit");
  await expect(row("Tour Company")).toBeVisible();

  await page.getByRole("link", { name: "Reservation" }).click();
  await button("Out Of Order").click();
  await submit("Out Of Order");
  await expect(win("Out Of Order").getByText("Room 101 is not available for these dates")).toBeVisible();
  await win("Out Of Order").getByLabel("Room No").selectOption({ label: "104, Single Room" });
  await submit("Out Of Order");
  await said("Room 104 is Out Of Order");
  await page.getByRole("link", { name: "Rooms View" }).click();
  await page.getByRole("button", { name: "Room 104, Maintenance" }).click();
  await submit("Out Of Order", "Back in service");
  await said("Room 104 is back in service");

  await page.getByRole("button", { name: "Room 201, Assigned, Liya Worku" }).click();
  await win("Booking").getByRole("button", { name: "Edit", exact: true }).click();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await win("Edit booking").getByLabel("Photo Id").setInputFiles({ name: "id.png", mimeType: "image/png", buffer: png });
  await said("Photo Id uploaded");
  const photo = (await win("Edit booking").getByRole("link", { name: "View" }).getAttribute("href"))!;
  expect((await page.request.get(photo)).headers()["content-type"]).toBe("image/png");
  // the camera of a phone makes larger pictures than can be saved, so the page makes them smaller
  const camera = Buffer.from(await page.evaluate(async () => {
    const c = Object.assign(document.createElement("canvas"), { width: 4000, height: 3000 }), p = c.getContext("2d")!, noise = p.createImageData(4000, 3000);
    for (let i = 0; i < noise.data.length; i++) noise.data[i] = i % 4 === 3 ? 255 : (i * 7919) % 251;
    p.putImageData(noise, 0, 0);
    return c.toDataURL("image/jpeg", 1).split(",")[1];
  }), "base64");
  expect(camera.length).toBeGreaterThan(4 * 1024 * 1024);
  await win("Edit booking").getByLabel("Photo Id").setInputFiles({ name: "camera.jpg", mimeType: "image/jpeg", buffer: camera });
  await expect.poll(async () => (await page.request.get(photo)).headers()["content-type"]).toBe("image/jpeg");
  await page.goto(HOTEL + "/dashboard");
  await expect(page.getByRole("main").last()).toContainText("190");
  await signOut(page);
  // signed out, the picture is private
  expect((await page.request.get(photo)).headers()["content-type"] ?? "").not.toContain("image");
});

test("a role sees only its own screens and buttons", async () => {
  await signIn(page, "abel.lake");
  await expect(page).toHaveURL(HOTEL + "/reservation");
  await expect(page.getByRole("navigation", { name: "Menu" }).getByRole("link")).toHaveCount(1);
  await expect(button("Create Reservation")).toHaveCount(0);
  await page.goto(HOTEL + "/expenses");
  await expect(page).toHaveURL(HOTEL + "/reservation");
  await signOut(page);
});

test("every screen opens and fits on a phone", async () => {
  await signIn(page, "superadmin");
  await page.setViewportSize({ width: 390, height: 844 });
  const screens = ["dashboard", "stay-view", "rooms-view", "reservation", "guests", "reports", "expenses", "logs", "staff", "room-types", "analytics/performance", "analytics/trends"].map((s) => `${HOTEL}/${s}`);
  for (const url of [...["hotels", "roles", "usernames", "logs"].map((s) => `/admin/${s}`), ...screens]) {
    await page.goto(url);
    await expect(page.locator("h1").first(), url).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${url} is wider than the phone`).toBeLessThanOrEqual(0);
  }
  await page.goto(HOTEL + "/reservation");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("link", { name: "Guests" }).click();
  await expect(page).toHaveURL(HOTEL + "/guests");
  // pulling the page down loads it again on a phone, but not while somebody types in a window
  const pull = () => page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);
  await page.goto(HOTEL + "/reservation");
  expect(await pull()).toBe("auto");
  await page.getByRole("button", { name: "Create Reservation" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await pull()).toBe("contain");
});

test("an amount is found with and without its comma", async () => {
  await page.goto(HOTEL + "/room-types");
  await button("Add Room Type").click();
  const w = win("Add Room Type");
  await w.getByLabel("Room Type").fill("Suite");
  await w.getByLabel(/^Rate/).fill("3800");
  await w.getByLabel("Room No.").fill("901");
  await submit("Add Room Type");
  await said("Suite: saved");
  for (const typed of ["3800", "3,800"]) {
    await page.getByLabel("Search:").fill(typed);
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await expect(row("Suite")).toBeVisible();
  }
});

test("opening a screen again from the menu shows the usual dates in the boxes", async () => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(HOTEL + "/reservation?from=2026-01-05&to=2026-02-05");
  await expect(page.getByLabel("From Date:")).toHaveValue("2026-01-05");
  await page.getByRole("navigation", { name: "Menu" }).getByRole("link", { name: "Reservation" }).click();
  await expect(page).toHaveURL(HOTEL + "/reservation");
  await expect(page.getByLabel("From Date:")).not.toHaveValue("2026-01-05");
});

test("a computer with a wrong clock still gets the right day", async ({ browser }) => {
  const wrong = await (await browser.newContext()).newPage(), day = async (p: Page) => {
    await p.goto(HOTEL + "/reservation");
    await p.getByRole("button", { name: "Create Reservation" }).click();
    return p.getByLabel("Check-In Date:").inputValue();
  };
  await wrong.clock.install({ time: Date.now() - 3 * 864e5 });
  await signIn(wrong, "superadmin");
  expect(await day(wrong)).toBe(await day(page));
  // the clock is corrected while the page is open
  await wrong.keyboard.press("Escape");
  await wrong.clock.setSystemTime(Date.now());
  const answer = wrong.waitForResponse((r) => r.url().includes("_rsc"));
  await wrong.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await answer;
  await expect(async () => {
    await wrong.getByRole("button", { name: "Create Reservation" }).click();
    const now = await wrong.getByLabel("Check-In Date:").inputValue();
    await wrong.keyboard.press("Escape");
    expect(now).toBe(today);
  }).toPass({ timeout: 5000 });
  await wrong.context().close();
});

test("messages also work in an older browser", async ({ browser }) => {
  const old = await (await browser.newContext()).newPage();
  watch(old);
  await old.addInitScript(() => {
    Object.assign(HTMLElement.prototype, { showPopover: undefined, hidePopover: undefined });
    const matches = Element.prototype.matches;
    Element.prototype.matches = function (s: string) { if (s.includes("popover")) throw new Error("not a valid selector"); return matches.call(this, s); };
  });
  await signIn(old, "superadmin");
  await old.getByRole("button", { name: "Notifications" }).click();
  await expect(old.getByRole("status")).toBeVisible();
  await expect(old.getByRole("status")).toBeHidden({ timeout: 6000 });
  await old.context().close();
});

test("a booking that stays open shows what another desk changed", async ({ browser }) => {
  await page.goto(HOTEL + "/reservation");
  await button("Create Reservation").click();
  await win("New Reservation").getByLabel("Name:", { exact: true }).fill("Two Desks");
  await win("New Reservation").getByLabel(/Per day/).fill("100");
  await submit("New Reservation");
  await expect(win("Booking")).toContainText("Amount   : 100");

  const other = await (await browser.newContext()).newPage(), last = other.getByRole("dialog").last();
  watch(other);
  await signIn(other, "superadmin");
  await other.goto(HOTEL + "/reservation");
  await other.getByRole("button", { name: "Two Desks" }).first().click();
  await last.getByRole("button", { name: "Add Payment" }).click();
  await last.getByRole("button", { name: "Submit" }).click();
  await expect(other.getByRole("status").filter({ hasText: "Payment added" })).toBeVisible();
  await other.context().close();

  await win("Booking").getByRole("button", { name: "Invoice", exact: true }).dblclick();
  await expect(win("Invoice")).toContainText(/Balance\s*\w+ 0\.00/);
  await expect(page.getByRole("dialog", { name: "Invoice" })).toHaveCount(1);
  // printing must not keep the keyboard
  await win("Invoice").getByRole("button", { name: "Print" }).click();
  await page.waitForTimeout(1000);
  await page.keyboard.press("Escape");
  await win("Booking").getByRole("button", { name: "Add Payment" }).click();
  await submit("Add Payment");
  await expect(win("Add Payment")).toContainText("more than the balance");
  await page.keyboard.press("Escape");
  await expect(win("Booking")).toContainText(/Balance\s+: 0/);
});

test("scrolling with the mouse never changes an amount", async () => {
  await page.setViewportSize({ width: 1100, height: 500 });
  await page.goto(HOTEL + "/reservation");
  await button("Create Reservation").click();
  const rate = win("New Reservation").getByLabel(/Per day/);
  await rate.fill("1000");
  await rate.hover();
  for (let i = 0; i < 4; i++) await page.mouse.wheel(0, 100);
  await expect.poll(() => win("New Reservation").evaluate((d) => d.scrollTop)).toBeGreaterThan(0);
  await expect(rate).toHaveValue("1000");
});

test("every column of a wide report fits on the paper", async () => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(HOTEL + "/reports?kind=Arrival+Report");
  await page.evaluate(() => {
    const real = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "contentWindow")!;
    Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
      configurable: true,
      get() {
        const w = real.get!.call(this) as Window;
        w.print = () => { const d = w.document.documentElement; document.body.dataset.paper = `${d.querySelectorAll("th").length} columns, ${d.scrollWidth <= w.innerWidth ? "all fit" : "cut off"}`; };
        return w;
      },
    });
  });
  await button("Print").click();
  await expect(page.locator("body")).toHaveAttribute("data-paper", "23 columns, all fit");

  // with slow internet it waits for the styles, and does not print without them
  await page.evaluate(() => { delete document.body.dataset.paper; });
  const slow = async (route: Route) => { await new Promise((r) => setTimeout(r, 1200)); await route.continue(); };
  await page.route("**/*.css", slow);
  await page.evaluate(() => {
    const now = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "contentWindow")!;
    Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
      configurable: true,
      get() {
        const w = now.get!.call(this) as Window;
        w.print = () => { document.body.dataset.paper = w.getComputedStyle(w.document.querySelector("th")!).backgroundColor; };
        return w;
      },
    });
  });
  await button("Print").click();
  await expect(page.locator("body")).toHaveAttribute("data-paper", "rgb(58, 73, 80)");
  await page.unroute("**/*.css", slow);
});

test("Submit pressed again after a lost answer saves the money once", async () => {
  await page.goto(HOTEL + "/expenses");
  await button("Deposit").click();
  await fill("Deposit", { Name: "Lost Answer", Amount: "12" });
  let sent = 0;
  await page.route("**/expenses", async (r) => { if (r.request().method() !== "POST" || sent++) return r.continue(); await r.fetch(); await r.abort(); });
  await submit("Deposit");
  await expect(win("Deposit")).toContainText("Could not reach the server");
  await submit("Deposit");
  await said("Deposit: saved");
  await page.unrouteAll({ behavior: "wait" });
  problems.splice(0);
  await page.goto(HOTEL + "/expenses");
  await expect(row("Lost Answer")).toHaveCount(1);
});

test("without internet the screen stays, and the booking window comes back by itself", async () => {
  await page.goto(HOTEL + "/rooms-view");
  await button("New Reservation").click();
  await fill("New Reservation", { "Name:": "Still Typing" });
  await page.context().setOffline(true);
  const look = () => page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await look();
  await page.waitForTimeout(1000);
  await expect(win("New Reservation").getByLabel("Name:", { exact: true })).toHaveValue("Still Typing");
  await page.context().setOffline(false);
  await page.keyboard.press("Escape");

  await page.goto(HOTEL + "/reservation");
  await page.context().setOffline(true);
  await button("Two Desks").first().click();
  await expect(win("Booking")).toContainText("Could not reach the server. Trying again...");
  await page.context().setOffline(false);
  await expect(win("Booking")).toContainText("Booking ID");
  await page.keyboard.press("Escape");
  await page.context().setOffline(true);
  await button("Account").click();
  await button("Signout").click();
  await said("You are still signed in");
  await page.context().setOffline(false);
  await button("Signout").click();
  await page.waitForURL("**/login");
  await page.getByLabel("Username").fill("hana.lake");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.context().setOffline(true);
  await button("Sign In").click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not reach the server" })).toBeVisible();
  await page.context().setOffline(false);
  await button("Sign In").click();
  await expect(page).toHaveURL(HOTEL + "/dashboard");
  problems.splice(0);
});

test("after an update the page is not loaded again under an open window", async () => {
  await page.goto(HOTEL + "/rooms-view");
  await page.waitForLoadState("networkidle");
  const asked: string[] = [], hear = (r: Request) => { if (r.url().includes("_rsc")) asked.push(r.url()); };
  const look = async () => {
    const answer = page.waitForResponse("**/online");
    await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await answer;
    await page.waitForTimeout(500);
  };
  await page.route("**/online", (r) => r.fulfill({ status: 204, headers: { "X-Since": "another server", "X-Signed-In": "yes" } }));
  page.on("request", hear);
  await button("New Reservation").click();
  await look();
  expect(asked).toEqual([]);
  await page.keyboard.press("Escape");
  await look();
  expect(asked.length).toBeGreaterThan(0);
  page.off("request", hear);
  await page.unroute("**/online");
});

test("when the sign-in ends after 12 hours, an open window stays and can still be saved", async () => {
  await page.goto(HOTEL + "/rooms-view");
  await page.waitForLoadState("networkidle");
  await button("New Reservation").click();
  await fill("New Reservation", { "Name:": "Long Shift" });
  const kept = await page.context().cookies();
  await page.context().clearCookies();
  const answer = page.waitForResponse("**/online");
  await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
  await answer;
  await page.waitForTimeout(500);
  await submit("New Reservation");
  await expect(win("New Reservation")).toContainText("Your session has ended. Sign in again in a new tab");
  await expect(win("New Reservation").getByLabel("Name:", { exact: true })).toHaveValue("Long Shift");
  await page.context().addCookies(kept);
  await submit("New Reservation");
  await expect(win("Booking")).toContainText("Long Shift");
  await page.keyboard.press("Escape");
});
