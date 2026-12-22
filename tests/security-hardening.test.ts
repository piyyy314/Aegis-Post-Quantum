import assert from "node:assert/strict";
import { test } from "node:test";
import { FirewallManager, HoneypotEngine, isValidIp } from "../server/honeypot";

test("host firewall enforcement is disabled by default", async () => {
  const firewall = new FirewallManager();
  assert.equal(firewall.isAutoBlockEnabled(), false);
  const result = await firewall.executeFirewallCommand("iptables -F");
  assert.equal(result.success, false);
  assert.match(result.output, /disabled/i);
});

test("block requests are recorded as not enforced, never as executed", async () => {
  const firewall = new FirewallManager();
  const rule = await firewall.blockIp("203.0.113.7", "test");
  assert.equal(rule.executionStatus, "NOT_ENFORCED");
  assert.match(rule.commandExecuted, /NOT_EXECUTED/);
  assert.equal(rule.packetsDropped, 0);
});

test("loopback addresses cannot be inserted into the firewall ledger", async () => {
  const firewall = new FirewallManager();
  await assert.rejects(() => firewall.blockIp("127.0.0.1"), /loopback/i);
  await assert.rejects(() => firewall.blockIp("::1"), /loopback/i);
});

test("honeypot listeners remain disabled unless explicitly enabled", () => {
  const previous = process.env.AEGIS_ENABLE_HONEYPOT_LISTENERS;
  const previousWeb = process.env.AEGIS_ENABLE_WEB_HONEYPOT;
  delete process.env.AEGIS_ENABLE_HONEYPOT_LISTENERS;
  delete process.env.AEGIS_ENABLE_WEB_HONEYPOT;
  try {
    const honeypot = new HoneypotEngine(new FirewallManager());
    const status = honeypot.getStatus();
    assert.equal(status.sshOnline, false);
    assert.equal(status.telnetOnline, false);
    assert.equal(status.webTrapsOnline, false);
    assert.equal(status.autoBlockEnabled, false);
  } finally {
    if (previous === undefined) delete process.env.AEGIS_ENABLE_HONEYPOT_LISTENERS;
    else process.env.AEGIS_ENABLE_HONEYPOT_LISTENERS = previous;
    if (previousWeb === undefined) delete process.env.AEGIS_ENABLE_WEB_HONEYPOT;
    else process.env.AEGIS_ENABLE_WEB_HONEYPOT = previousWeb;
  }
});

test("IP validation rejects malformed values", () => {
  assert.equal(isValidIp("203.0.113.7"), true);
  assert.equal(isValidIp("300.0.0.1"), false);
  assert.equal(isValidIp("not-an-ip"), false);
});
