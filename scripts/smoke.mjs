import { spawn } from "node:child_process";

const PORT = process.env.SMOKE_PORT || "3010";
const BASE_URL = `http://localhost:${PORT}`;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetchWithTimeout(`${BASE_URL}/`, {}, 2000);
      if (res.ok) return;
    } catch {}
    await sleep(250);
  }
  throw new Error("Server did not start in time");
}

async function json(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Expected JSON but got: ${text.slice(0, 200)}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  const server =
    process.platform === "win32"
      ? spawn("cmd.exe", ["/c", "npx", "--yes", "tsx", "src/server.ts"], {
          env: { ...process.env, PORT, NODE_ENV: "test" },
          stdio: ["ignore", "pipe", "pipe"],
        })
      : spawn("npx", ["--yes", "tsx", "src/server.ts"], {
          env: { ...process.env, PORT, NODE_ENV: "test" },
          stdio: ["ignore", "pipe", "pipe"],
        });

  let serverOutput = "";
  server.stdout.on("data", (d) => {
    serverOutput += d.toString();
  });
  server.stderr.on("data", (d) => {
    serverOutput += d.toString();
  });

  try {
    await waitForServer();
    console.log(`server up: ${BASE_URL}`);

    // Root
    {
      const res = await fetchWithTimeout(`${BASE_URL}/`);
      assert(res.status === 200, `GET / expected 200, got ${res.status}`);
    }

    // Register + Login
    console.log("auth: register/login");
    const suffix = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
    const username = `user_${suffix}`;
    const email = `user_${suffix}@example.com`;
    const password = "password123";

    {
      const res = await fetchWithTimeout(`${BASE_URL}/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username,
          email,
          password,
          fullName: "Smoke Test",
          preferredLanguage: "en",
        }),
      });
      assert(
        res.status === 201,
        `POST /auth/register expected 201, got ${res.status}`,
      );
    }

    let token;
    {
      const res = await fetchWithTimeout(`${BASE_URL}/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, deviceName: "smoke" }),
      });
      assert(res.ok, `POST /auth/login expected 200, got ${res.status}`);
      const body = await json(res);
      token = body.token;
      assert(typeof token === "string" && token.length > 10, "Missing token");
    }

    const authHeaders = { authorization: `Bearer ${token}` };

    // Auth me / sessions
    console.log("auth: me/sessions");
    {
      const res = await fetchWithTimeout(`${BASE_URL}/auth/me`, {
        headers: authHeaders,
      });
      assert(res.ok, `GET /auth/me expected 200, got ${res.status}`);
    }
    {
      const res = await fetchWithTimeout(`${BASE_URL}/auth/sessions`, {
        headers: authHeaders,
      });
      assert(res.ok, `GET /auth/sessions expected 200, got ${res.status}`);
    }

    // Create Account
    console.log("accounts: create");
    let accountId;
    {
      const res = await fetchWithTimeout(`${BASE_URL}/accounts`, {
        method: "POST",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          name: "Wallet",
          description: "smoke",
          balance: 0,
        }),
      });
      assert(res.status === 201, `POST /accounts expected 201, got ${res.status}`);
      const body = await json(res);
      accountId = body.account?.id;
      assert(accountId, "Missing accountId");
    }

    // Create Categories
    console.log("categories: create");
    let incomeCategoryId;
    let expenseCategoryId;
    {
      const res = await fetchWithTimeout(`${BASE_URL}/categories`, {
        method: "POST",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({ name: "Salary", type: "INCOME" }),
      });
      assert(
        res.status === 201,
        `POST /categories (income) expected 201, got ${res.status}`,
      );
      const body = await json(res);
      incomeCategoryId = body.category?.id;
      assert(incomeCategoryId, "Missing incomeCategoryId");
    }
    {
      const res = await fetchWithTimeout(`${BASE_URL}/categories`, {
        method: "POST",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({ name: "Food", type: "EXPENSE" }),
      });
      assert(
        res.status === 201,
        `POST /categories (expense) expected 201, got ${res.status}`,
      );
      const body = await json(res);
      expenseCategoryId = body.category?.id;
      assert(expenseCategoryId, "Missing expenseCategoryId");
    }

    // Create Transactions
    console.log("transactions: create/list/detail");
    let incomeTxId;
    let expenseTxId;
    const today = new Date().toISOString();
    {
      const res = await fetchWithTimeout(`${BASE_URL}/transactions`, {
        method: "POST",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          accountId,
          categoryId: incomeCategoryId,
          amount: 500,
          type: "INCOME",
          transactionDate: today,
          note: "salary",
        }),
      });
      assert(
        res.status === 201,
        `POST /transactions (income) expected 201, got ${res.status}`,
      );
      const body = await json(res);
      incomeTxId = body.transaction?.id;
      assert(incomeTxId, "Missing incomeTxId");
    }
    {
      const res = await fetchWithTimeout(`${BASE_URL}/transactions`, {
        method: "POST",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          accountId,
          categoryId: expenseCategoryId,
          amount: 100,
          type: "EXPENSE",
          transactionDate: today,
          note: "food",
        }),
      });
      assert(
        res.status === 201,
        `POST /transactions (expense) expected 201, got ${res.status}`,
      );
      const body = await json(res);
      expenseTxId = body.transaction?.id;
      assert(expenseTxId, "Missing expenseTxId");
    }

    // List + Detail
    {
      const res = await fetchWithTimeout(
        `${BASE_URL}/transactions?limit=10&page=1&type=EXPENSE`,
        { headers: authHeaders },
      );
      assert(res.ok, `GET /transactions expected 200, got ${res.status}`);
      const body = await json(res);
      assert(body.pagination?.limit === 10, "Pagination limit mismatch");
    }
    {
      const res = await fetchWithTimeout(`${BASE_URL}/transactions/${incomeTxId}`, {
        headers: authHeaders,
      });
      assert(res.ok, `GET /transactions/:id expected 200, got ${res.status}`);
    }

    // Summary
    console.log("summary: read/export");
    {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();
      const res = await fetchWithTimeout(
        `${BASE_URL}/summary?period=monthly&month=${month}&year=${year}`,
        { headers: authHeaders },
      );
      assert(res.ok, `GET /summary expected 200, got ${res.status}`);
    }

    // Summary export
    {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();
      const res = await fetchWithTimeout(
        `${BASE_URL}/summary/export/json?period=monthly&month=${month}&year=${year}`,
        { headers: authHeaders },
      );
      assert(res.ok, `GET /summary/export/json expected 200, got ${res.status}`);
    }
    {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();
      const res = await fetchWithTimeout(
        `${BASE_URL}/summary/export/csv?period=monthly&month=${month}&year=${year}`,
        { headers: authHeaders },
      );
      assert(res.ok, `GET /summary/export/csv expected 200, got ${res.status}`);
      const ct = res.headers.get("content-type") || "";
      assert(ct.includes("text/csv"), `Expected CSV content-type, got ${ct}`);
    }
    {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();
      const res = await fetchWithTimeout(
        `${BASE_URL}/summary/export/excel?period=monthly&month=${month}&year=${year}`,
        { headers: authHeaders },
      );
      assert(res.ok, `GET /summary/export/excel expected 200, got ${res.status}`);
      const ct = res.headers.get("content-type") || "";
      assert(
        ct.includes("application/vnd.openxmlformats"),
        `Expected Excel content-type, got ${ct}`,
      );
    }

    // Transactions export
    console.log("transactions: export/import");
    {
      const res = await fetchWithTimeout(`${BASE_URL}/export/json`, {
        headers: authHeaders,
      });
      assert(res.ok, `GET /export/json expected 200, got ${res.status}`);
    }
    {
      const res = await fetchWithTimeout(`${BASE_URL}/export/csv`, {
        headers: authHeaders,
      });
      assert(res.ok, `GET /export/csv expected 200, got ${res.status}`);
    }
    {
      const res = await fetchWithTimeout(`${BASE_URL}/export/excel`, {
        headers: authHeaders,
      });
      assert(res.ok, `GET /export/excel expected 200, got ${res.status}`);
    }

    // Import JSON (re-import one tx)
    {
      const payload = JSON.stringify([
        {
          accountId,
          categoryId: incomeCategoryId,
          amount: 1,
          type: "INCOME",
          transactionDate: today,
          note: "imported",
        },
      ]);
      const fd = new FormData();
      fd.append(
        "file",
        new Blob([payload], { type: "application/json" }),
        "transactions.json",
      );
      const res = await fetchWithTimeout(`${BASE_URL}/import/json`, {
        method: "POST",
        headers: authHeaders,
        body: fd,
      });
      assert(res.ok, `POST /import/json expected 200, got ${res.status}`);
    }

    // Slip upload (use 1x1 png)
    console.log("slip: upload");
    {
      const pngBase64 =
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/6X0nQAAAABJRU5ErkJggg==";
      const buf = Buffer.from(pngBase64, "base64");
      const fd = new FormData();
      fd.append("slip", new Blob([buf], { type: "image/png" }), "slip.png");
      const res = await fetchWithTimeout(`${BASE_URL}/transactions/${expenseTxId}/slip`, {
        method: "POST",
        headers: authHeaders,
        body: fd,
      });
      assert(
        res.status === 201,
        `POST /transactions/:id/slip expected 201, got ${res.status}`,
      );
    }

    // Budget + daily allowance
    console.log("budget: upsert/daily-allowance");
    {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();
      const res = await fetchWithTimeout(`${BASE_URL}/monthly-budgets`, {
        method: "POST",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({ month, year, amount: 300 }),
      });
      assert(res.ok, `POST /monthly-budgets expected 200, got ${res.status}`);
    }
    {
      const now = new Date();
      const month = now.getMonth() + 1;
      const year = now.getFullYear();
      const res = await fetchWithTimeout(
        `${BASE_URL}/daily-allowance?month=${month}&year=${year}&mode=budget`,
        { headers: authHeaders },
      );
      assert(res.ok, `GET /daily-allowance expected 200, got ${res.status}`);
    }

    // Logout + verify token invalid
    console.log("auth: logout");
    {
      const res = await fetchWithTimeout(`${BASE_URL}/auth/logout`, {
        method: "POST",
        headers: authHeaders,
      });
      assert(res.ok, `POST /auth/logout expected 200, got ${res.status}`);
    }
    {
      const res = await fetchWithTimeout(`${BASE_URL}/auth/me`, {
        headers: authHeaders,
      });
      assert(res.status === 401, `After logout, GET /auth/me expected 401`);
    }

    console.log("SMOKE_OK");
  } finally {
    server.kill("SIGTERM");
  }
}

main().catch((e) => {
  console.error("SMOKE_FAIL", e?.stack || e);
  process.exitCode = 1;
});

