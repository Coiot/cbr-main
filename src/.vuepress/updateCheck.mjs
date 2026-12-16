const CHECK_INTERVAL = 60_000;

function showUpdateNotice() {
  if (document.querySelector(".chunk-recovery, .site-update")) return;

  const notice = document.createElement("aside");
  notice.className = "site-update";
  notice.setAttribute("role", "status");
  notice.textContent = "Website updated. Reload to see the latest version.";

  const reload = document.createElement("button");
  reload.type = "button";
  reload.textContent = "Reload";
  reload.addEventListener("click", () => window.location.reload());

  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.textContent = "Dismiss";
  dismiss.addEventListener("click", () => notice.remove());

  notice.append(reload, dismiss);
  document.body.appendChild(notice);
}

export function installUpdateCheck(router, buildId) {
  let nextCheck = 0;
  let pending = false;
  let notifiedVersion;

  async function check() {
    if (document.hidden || pending || Date.now() < nextCheck) return;
    pending = true;
    nextCheck = Date.now() + CHECK_INTERVAL;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch("/version.json", { cache: "no-store", signal: controller.signal });
      if (!response.ok) return;
      const { version } = await response.json();
      if (typeof version !== "string" || !version.trim()) return;
      if (version === buildId) {
        document.querySelector(".site-update")?.remove();
        notifiedVersion = undefined;
      } else if (version !== notifiedVersion) {
        notifiedVersion = version;
        showUpdateNotice();
      }
    } catch {
      // Offline or temporarily unavailable. Retry on a later visit or navigation.
    } finally {
      clearTimeout(timeout);
      pending = false;
    }
  }

  document.addEventListener("visibilitychange", check);
  window.addEventListener("pageshow", check);
  window.addEventListener("focus", check);
  router.afterEach(check);
}
