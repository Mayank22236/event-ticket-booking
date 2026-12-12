// UI-only checks: API responses below are explicit test fixtures, never app fallbacks.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
(async () => {
  const folder = path.resolve('reports/screenshots');
  await fs.mkdir(folder, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH && {
      executablePath: process.env.CHROMIUM_PATH,
    }),
    args: ['--no-sandbox'],
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1050 },
  });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error('BROWSER', e.message);
  });
  let currentUser = {
    id: '1',
    name: 'Mayank Gupta',
    email: 'mayank@example.test',
    role: 'admin',
  };
  let events = [
    {
      _id: '1',
      eventCode: 'MUSIC001',
      name: 'An evening, unplugged.',
      venue: 'The Courtyard, Indore',
      category: 'concert',
      dateTime: new Date(Date.now() + 86400000 * 10).toISOString(),
      ticketPrice: 799,
      seatsAvailable: 120,
    },
    {
      _id: '2',
      eventCode: 'TECH002',
      name: 'Ideas worth gathering for.',
      venue: 'Convention Centre, Bengaluru',
      category: 'conference',
      dateTime: new Date(Date.now() + 86400000 * 12).toISOString(),
      ticketPrice: 1499,
      seatsAvailable: 80,
    },
    {
      _id: '3',
      eventCode: 'PLAY003',
      name: 'Under the floodlights.',
      venue: 'City Arena, Mumbai',
      category: 'sports',
      dateTime: new Date(Date.now() + 86400000 * 15).toISOString(),
      ticketPrice: 499,
      seatsAvailable: 0,
    },
    {
      _id: '4',
      eventCode: 'STAGE004',
      name: 'Stories after sunset.',
      venue: 'Little Theatre, Pune',
      category: 'theatre',
      dateTime: new Date(Date.now() + 86400000 * 18).toISOString(),
      ticketPrice: 650,
      seatsAvailable: 45,
    },
  ];
  let bookings = [];
  let rejectNextBooking = true;
  let lastSearch;
  let mutation;
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const body = req.postDataJSON();
    const json = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(data),
      });
    if (url.pathname === '/api/auth/me') return json({ user: currentUser });
    if (url.pathname === '/api/auth/login') {
      if (body.password === 'WrongPassword')
        return json({ message: 'Invalid email or password' }, 401);
      return json({ user: currentUser, token: 'fixture-token' });
    }
    if (url.pathname === '/api/auth/register') {
      currentUser = { ...currentUser, id: '2', name: body.name, role: 'user' };
      return json({ user: currentUser, token: 'fixture-token' }, 201);
    }
    if (url.pathname === '/api/bookings/me')
      return json({
        bookings: bookings
          .filter((b) => b.user === currentUser.id)
          .map((b) => ({
            ...b,
            event: events.find((e) => e._id === b.event) ?? null,
          })),
      });
    if (url.pathname.endsWith('/book')) {
      if (rejectNextBooking) {
        rejectNextBooking = false;
        return json(
          {
            message:
              'Not enough seats available. Refresh and choose fewer tickets.',
          },
          409,
        );
      }
      const event = events.find((e) => e._id === url.pathname.split('/')[3]);
      event.seatsAvailable -= body.tickets;
      const booking = {
        _id: 'booking' + (bookings.length + 1),
        user: currentUser.id,
        event: event._id,
        tickets: body.tickets,
        unitPrice: event.ticketPrice,
        totalPrice: (Math.round(event.ticketPrice * 100) * body.tickets) / 100,
        bookedAt: new Date().toISOString(),
        status: 'confirmed',
      };
      bookings.push(booking);
      return json({ booking, event }, 201);
    }
    if (url.pathname.endsWith('/cancel')) {
      const booking = bookings.find(
        (b) => b._id === url.pathname.split('/')[3],
      );
      if (booking.status === 'cancelled')
        return json({ message: 'Already cancelled' }, 409);
      booking.status = 'cancelled';
      const event = events.find((e) => e._id === booking.event);
      event.seatsAvailable += booking.tickets;
      return json({ booking, event });
    }
    if (req.method() === 'GET' && url.pathname.startsWith('/api/events')) {
      lastSearch = Object.fromEntries(url.searchParams);
      let list = events;
      if (lastSearch.category)
        list = list.filter((e) => e.category === lastSearch.category);
      if (lastSearch.name)
        list = list.filter((e) =>
          e.name.toLowerCase().includes(lastSearch.name.toLowerCase()),
        );
      return json({ events: list });
    }
    mutation = { method: req.method(), path: url.pathname, body };
    if (req.method() === 'POST' && url.pathname === '/api/events') {
      const event = { _id: '5', ...body };
      events.push(event);
      return json({ event }, 201);
    }
    const id = url.pathname.split('/')[3];
    if (req.method() === 'DELETE') {
      events = events.filter((e) => e._id !== id);
      return route.fulfill({ status: 204 });
    }
    if (url.pathname.endsWith('/add-seats')) {
      const e = events.find((e) => e._id === id);
      e.seatsAvailable += body.seats;
      return json({ event: e });
    }
    if (req.method() === 'PUT') {
      const event = events.find((e) => e._id === id);
      Object.assign(event, body);
      return json({ event });
    }
    return json({ message: 'Unmocked route' }, 500);
  });
  const passed = [];
  const base = process.env.UI_BASE_URL ?? 'http://127.0.0.1:5173';
  await page.goto(base + '/admin/events');
  await page.waitForURL('**/login');
  passed.push('Unauthenticated admin route redirects to login');
  await page.screenshot({
    path: path.join(folder, 'login-desktop.png'),
    fullPage: true,
  });
  await page.getByLabel('Email address').fill('mayank@example.test');
  await page.getByLabel('Password', { exact: true }).fill('WrongPassword');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page
    .getByRole('alert')
    .filter({ hasText: 'Invalid email or password' })
    .waitFor();
  passed.push('Login API errors are visible');
  await page.getByLabel('Password', { exact: true }).fill('StrongPass123!');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await page.waitForURL('**/admin/events');
  await page
    .getByText('An evening, unplugged.', { exact: true })
    .waitFor({ timeout: 10000 })
    .catch(async (e) => {
      console.error(await page.locator('body').innerText());
      await page.screenshot({ path: 'reports/screenshots/debug.png' });
      throw e;
    });
  passed.push('Admin login reaches event management');
  await page.screenshot({
    path: path.join(folder, 'admin-desktop.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Create event', exact: true }).click();
  await page.getByLabel('Event name', { exact: true }).fill('New experience');
  await page.getByLabel('Event code').fill('NEW005');
  await page.getByLabel('Venue', { exact: true }).fill('Indore');
  await page.getByLabel('Date and time').fill('2030-06-20T18:30');
  await page.getByLabel('Ticket price').fill('500');
  await page.getByLabel('Available seats').fill('100');
  await page.getByRole('button', { name: 'Save event' }).click();
  await page.getByText('New experience', { exact: true }).waitFor();
  assert.equal(mutation.body.ticketPrice, 500);
  assert.equal(mutation.body.seatsAvailable, 100);
  assert.match(mutation.body.dateTime, /Z$/);
  passed.push('Create event sends numeric values and ISO time');
  await page
    .getByRole('button', { name: 'Add seats to New experience' })
    .click();
  await page.getByLabel('Seats to add').fill('50');
  await page.getByRole('button', { name: 'Add seats', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Seats added' }).waitFor();
  assert.equal(mutation.body.seats, 50);
  passed.push('Add seats uses dedicated endpoint');
  await page.getByRole('button', { name: 'Edit New experience' }).click();
  await page
    .getByLabel('Event name', { exact: true })
    .fill('Updated experience');
  await page.getByRole('button', { name: 'Save event' }).click();
  await page.getByText('Updated experience', { exact: true }).waitFor();
  assert.equal(mutation.body.seatsAvailable, undefined);
  passed.push('Editing preserves seat availability');
  await page.getByRole('button', { name: 'Delete Updated experience' }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(
    await page.getByText('Updated experience', { exact: true }).count(),
    1,
  );
  await page.getByRole('button', { name: 'Delete Updated experience' }).click();
  await page.getByRole('button', { name: 'Delete event', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Event deleted' }).waitFor();
  assert.equal(mutation.method, 'DELETE');
  passed.push('Delete requires explicit confirmation; Cancel preserves event');
  await page.getByRole('link', { name: 'Explore events', exact: true }).click();
  await page.locator('.event-card').first().waitFor();
  assert.equal(await page.locator('.event-card').count(), 4);
  await page.screenshot({
    path: path.join(folder, 'events-desktop.png'),
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Concert', exact: true }).click();
  await page.waitForFunction(
    () => document.querySelectorAll('.event-card').length === 1,
  );
  assert.equal(lastSearch.category, 'concert');
  passed.push('Category filter refreshes events');
  await page.getByRole('button', { name: 'All experiences' }).click();
  await page.getByLabel('Search event name').fill('zzzz-empty');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByText('No events found just yet.').waitFor();
  passed.push('Empty search state is displayed');
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.locator('.event-card').first().waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: path.join(folder, 'events-mobile.png'),
    fullPage: true,
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  passed.push('390px discovery layout has no horizontal overflow');
  assert.equal(
    await page
      .getByRole('button', { name: 'Book Under the floodlights.' })
      .isDisabled(),
    true,
  );
  passed.push('Sold-out event cannot be booked');
  await page.getByRole('link', { name: 'My Bookings', exact: true }).click();
  await page.getByText('Your next experience is waiting.').waitFor();
  passed.push('My Bookings has a useful empty state');
  await page
    .getByRole('link', { name: 'Explore events', exact: true })
    .first()
    .click();
  await page
    .getByRole('button', { name: 'Book An evening, unplugged.' })
    .click();
  await page.getByLabel('Number of tickets').fill('2');
  assert.equal(
    await page.locator('.booking-total strong').innerText(),
    '₹1,598.00',
  );
  await page
    .getByRole('button', { name: 'Confirm booking', exact: true })
    .click();
  await page
    .getByRole('alert')
    .filter({ hasText: 'Not enough seats' })
    .waitFor();
  assert.equal(bookings.length, 0);
  passed.push('Booking errors remain visible without false confirmation');
  await page
    .getByRole('button', { name: 'Confirm booking', exact: true })
    .click();
  await page
    .getByRole('status')
    .filter({ hasText: '2 tickets confirmed' })
    .waitFor();
  await page
    .locator('.event-card')
    .filter({ hasText: 'An evening, unplugged.' })
    .getByText('118 seats available')
    .waitFor();
  assert.equal(bookings[0].tickets, 2);
  passed.push(
    'Quantity, total, booking confirmation and available seats update',
  );
  events[0].ticketPrice = 999;
  await page.getByRole('link', { name: 'My Bookings', exact: true }).click();
  await page.locator('.booking-card').first().waitFor();
  assert.equal(
    await page.locator('.booking-price strong').innerText(),
    '₹1,598.00',
  );
  passed.push(
    'My Bookings displays the saved total after an event price change',
  );
  await page.screenshot({
    path: path.join(folder, 'bookings-mobile.png'),
    fullPage: true,
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  passed.push('390px My Bookings has no horizontal overflow');
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.screenshot({
    path: path.join(folder, 'bookings-desktop.png'),
    fullPage: true,
  });
  await page
    .getByRole('button', { name: 'Cancel booking', exact: true })
    .click();
  await page.getByRole('button', { name: 'Keep booking', exact: true }).click();
  assert.equal(bookings[0].status, 'confirmed');
  await page
    .getByRole('button', { name: 'Cancel booking', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Yes, cancel booking', exact: true })
    .click();
  await page
    .locator('.booking-card')
    .getByText('Cancelled', { exact: true })
    .waitFor();
  assert.equal(events[0].seatsAvailable, 120);
  assert.equal(
    await page
      .getByRole('button', { name: 'Cancel booking', exact: true })
      .count(),
    0,
  );
  passed.push(
    'Cancellation confirmation restores seats and removes repeat-cancel action',
  );
  await page.getByRole('link', { name: 'Explore events', exact: true }).click();
  await page
    .getByRole('button', { name: 'Book An evening, unplugged.' })
    .click();
  await page
    .getByRole('button', { name: 'Confirm booking', exact: true })
    .click();
  await page
    .getByRole('status')
    .filter({ hasText: '1 ticket confirmed' })
    .waitFor();
  events[0].dateTime = new Date(Date.now() - 1000).toISOString();
  await page.reload();
  await page.locator('.event-card').first().waitFor();
  assert.equal(
    await page
      .getByRole('button', { name: 'Book An evening, unplugged.' })
      .isDisabled(),
    true,
  );
  await page.getByRole('link', { name: 'My Bookings', exact: true }).click();
  await page.getByText('Cancellation closed', { exact: true }).waitFor();
  assert.equal(
    await page
      .getByRole('button', { name: 'Cancel booking', exact: true })
      .count(),
    0,
  );
  passed.push('Started events disable booking and close cancellation');
  await page.getByRole('button', { name: 'Log out', exact: true }).click();
  await page.waitForURL('**/login');
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem('gather.token')),
    null,
  );
  passed.push('Logout clears session');
  await page.getByRole('link', { name: 'Create an account' }).click();
  await page.getByLabel('Full name').fill('Normal User');
  await page.getByLabel('Email address').fill('normal@example.test');
  await page.getByLabel('Password', { exact: true }).fill('StrongPass123!');
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForURL('**/events');
  assert.equal(
    await page.getByRole('link', { name: 'Manage events' }).count(),
    0,
  );
  await page.goto(base + '/admin/events');
  await page.waitForURL('**/events');
  passed.push(
    'Normal user registration hides admin navigation and guards admin routes',
  );
  await page.getByRole('link', { name: 'My Bookings', exact: true }).click();
  await page.getByText('Your next experience is waiting.').waitFor();
  passed.push('A second user sees none of the first users bookings');
  assert.deepEqual(errors, []);
  passed.push('No uncaught browser JavaScript errors');
  await fs.writeFile(
    'reports/ui-checks.json',
    JSON.stringify(
      {
        mode: 'API fixtures, NOT live backend integration',
        passed,
        browserErrors: errors,
      },
      null,
      2,
    ),
  );
  console.log(`${passed.length} UI checks passed (API fixtures).`);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
