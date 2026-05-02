const { describe, test, mock } = require("node:test");
const assert = require("node:assert");
const StatusPage = require("../../server/model/status_page");
const dayjs = require("dayjs");
const utc = require("dayjs/plugin/utc");
const {
    STATUS_PAGE_ALL_UP,
    STATUS_PAGE_ALL_DOWN,
    STATUS_PAGE_PARTIAL_DOWN,
    STATUS_PAGE_MAINTENANCE,
} = require("../../src/util");
const { UptimeCalculator } = require("../../server/uptime-calculator");
const { UP, DOWN, PENDING, MAINTENANCE } = require("../../src/util");

dayjs.extend(utc);

describe("StatusPage", () => {
    describe("getStatusDescription()", () => {
        test("returns 'No Services' when status is -1", () => {
            const description = StatusPage.getStatusDescription(-1);
            assert.strictEqual(description, "No Services");
        });

        test("returns 'All Systems Operational' when all services are up", () => {
            const description = StatusPage.getStatusDescription(STATUS_PAGE_ALL_UP);
            assert.strictEqual(description, "All Systems Operational");
        });

        test("returns 'Partially Degraded Service' when some services are down", () => {
            const description = StatusPage.getStatusDescription(STATUS_PAGE_PARTIAL_DOWN);
            assert.strictEqual(description, "Partially Degraded Service");
        });

        test("returns 'Degraded Service' when all services are down", () => {
            const description = StatusPage.getStatusDescription(STATUS_PAGE_ALL_DOWN);
            assert.strictEqual(description, "Degraded Service");
        });

        test("returns 'Under maintenance' when status page is in maintenance", () => {
            const description = StatusPage.getStatusDescription(STATUS_PAGE_MAINTENANCE);
            assert.strictEqual(description, "Under maintenance");
        });

        test("returns '?' for unknown status values", () => {
            const description = StatusPage.getStatusDescription(999);
            assert.strictEqual(description, "?");
        });
    });

    describe("24h Uptime Grid API behavior", () => {
        test("getDataArrayTreatingPendingAsUp returns hourly data for status page grid", async () => {
            UptimeCalculator.currentDate = dayjs.utc("2023-08-12 20:46:59");

            let c = new UptimeCalculator();
            await c.update(UP);
            await c.update(PENDING);
            await c.update(PENDING);
            await c.update(DOWN);
            await c.update(MAINTENANCE);

            let data = c.getDataArrayTreatingPendingAsUp(24, "hour");
            assert.ok(data.length > 0);

            let lastHour = data[data.length - 1];
            assert.strictEqual(lastHour.up, 4);
            assert.strictEqual(lastHour.pending, undefined);
            assert.strictEqual(lastHour.maintenance, undefined);
            assert.strictEqual(lastHour.down, 1);
        });

        test("regular getDataArray keeps pending separate from down", async () => {
            UptimeCalculator.currentDate = dayjs.utc("2023-08-12 20:46:59");

            let c = new UptimeCalculator();
            await c.update(PENDING);
            await c.update(PENDING);
            await c.update(DOWN);
            await c.update(UP);

            let data = c.getDataArray(24, "hour");
            assert.ok(data.length > 0);

            let lastHour = data[data.length - 1];
            assert.strictEqual(lastHour.pending, 2);
            assert.strictEqual(lastHour.down, 1);
            assert.strictEqual(lastHour.up, 1);
        });
    });

    describe("renderRSS()", () => {
        const MOCK_FEED_URL = "http://localhost:3001/status/test";

        test("pubDate uses UTC timezone for heartbeat.time without timezone info", async () => {
            const mockStatusPage = {
                title: "Test Status Page",
            };

            const mockHeartbeats = [
                {
                    name: "Test Monitor",
                    monitorID: 1,
                    time: "2026-01-24 13:16:25.400",
                },
            ];

            mock.method(StatusPage, "getRSSPageData", async () => ({
                heartbeats: mockHeartbeats,
                statusDescription: "All Systems Operational",
            }));

            try {
                const rss = await StatusPage.renderRSS(mockStatusPage, MOCK_FEED_URL);

                assert.ok(rss.includes("<pubDate>Sat, 24 Jan 2026 13:16:25 GMT</pubDate>"));
            } finally {
                mock.restoreAll();
            }
        });
    });
});
