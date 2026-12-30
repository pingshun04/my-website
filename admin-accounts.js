async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(path, { ...options, headers, credentials: "same-origin" });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || "The request failed.");
    error.status = response.status;
    throw error;
  }
  return result;
}

const accountMessage = document.getElementById("accountMessage");
const adminRows = document.getElementById("adminRows");

function showMessage(message, isError = true) {
  accountMessage.textContent = message;
  accountMessage.classList.toggle("success", !isError);
  accountMessage.hidden = !message;
}

async function loadAccounts() {
  const accounts = await request("/api/admin/accounts");
  adminRows.replaceChildren();
  for (const account of accounts) {
    const row = document.createElement("tr");
    const username = document.createElement("td");
    username.textContent = account.username;
    const stateCell = document.createElement("td");
    const state = document.createElement("span");
    state.className = `account-status ${account.active ? "active" : "inactive"}`;
    state.textContent = account.active ? "Active" : "Inactive";
    stateCell.append(state);
    const created = document.createElement("td");
    created.textContent = new Date(account.created_at * 1000).toLocaleDateString();
    const actions = document.createElement("td");
    const actionWrap = document.createElement("div");
    actionWrap.className = "account-actions";
    if (account.role !== "superadmin") {
      const reset = document.createElement("button");
      reset.className = "button button-secondary";
      reset.type = "button";
      reset.textContent = "Reset password";
      reset.addEventListener("click", async () => {
        const password = window.prompt(`Enter a new password for ${account.username} (12-128 characters):`);
        if (password === null) return;
        try {
          await request(`/api/admin/accounts/${encodeURIComponent(account.id)}/password`, {
            method: "PUT",
            body: JSON.stringify({ password })
          });
          showMessage(`Password reset for ${account.username}.`, false);
        } catch (error) {
          showMessage(error.message);
        }
      });

      const toggle = document.createElement("button");
      toggle.className = `button ${account.active ? "button-secondary" : "button-primary"}`;
      toggle.type = "button";
      toggle.textContent = account.active ? "Deactivate" : "Activate";
      toggle.addEventListener("click", async () => {
        try {
          await request(`/api/admin/accounts/${encodeURIComponent(account.id)}/status`, {
            method: "PUT",
            body: JSON.stringify({ active: !account.active })
          });
          showMessage(`Account ${account.username} ${account.active ? "deactivated" : "activated"}.`, false);
          await loadAccounts();
        } catch (error) {
          showMessage(error.message);
        }
      });
      actionWrap.append(reset, toggle);
    } else {
      actionWrap.textContent = "Account manager";
    }
    actions.append(actionWrap);
    row.append(username, stateCell, created, actions);
    adminRows.append(row);
  }
}

document.getElementById("createAdminForm").addEventListener("submit", async event => {
  event.preventDefault();
  showMessage("");
  const form = new FormData(event.currentTarget);
  const submitButton = event.currentTarget.querySelector("button[type=submit]");
  submitButton.disabled = true;
  try {
    await request("/api/admin/accounts", {
      method: "POST",
      body: JSON.stringify({
        username: form.get("username"),
        password: form.get("password")
      })
    });
    event.currentTarget.reset();
    showMessage("Admin account created.", false);
    await loadAccounts();
  } catch (error) {
    showMessage(error.message);
  } finally {
    submitButton.disabled = false;
  }
});

document.getElementById("refreshAccounts").addEventListener("click", async () => {
  try {
    await loadAccounts();
    showMessage("");
  } catch (error) {
    showMessage(error.message);
  }
});

document.getElementById("logoutButton").addEventListener("click", async () => {
  try {
    await request("/api/admin/logout", { method: "POST" });
  } finally {
    window.location.assign("/admin/login");
  }
});

async function start() {
  try {
    const session = await request("/api/admin/session");
    if (!session.authenticated || !session.canManageAdmins) {
      window.location.assign(session.authenticated ? "/admin" : "/admin/login");
      return;
    }
    document.getElementById("adminUsername").textContent = session.username;
    await loadAccounts();
  } catch (error) {
    showMessage(error.message);
  }
}

start();
