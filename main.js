/* =====================================================================
 * Exotic Ragdoll HK 異國布偶島 — 共用互動及 GTM dataLayer 追蹤 (js/main.js)
 * ===================================================================== */

(function () {
  "use strict";

  // 確保 GTM dataLayer 已初始化
  window.dataLayer = window.dataLayer || [];

  /**
   * 推送 GA4 自訂事件：whatsapp_click
   * 可於 GTM 建立「自訂事件觸發條件」，事件名稱設為：whatsapp_click
   */
  function pushWhatsAppClickEvent(anchorEl) {
    var payload = {
      event: "whatsapp_click",
      button_location: anchorEl.getAttribute("data-location") || "unknown",
      link_url: anchorEl.getAttribute("href") || "",
      link_text: (anchorEl.textContent || "").trim(),
      clinic_name: anchorEl.getAttribute("data-clinic") || "",
      page_path: window.location.pathname,
      page_title: document.title
    };
    window.dataLayer.push(payload);
  }

  // 事件委派：攔截所有標記 data-track="whatsapp_click" 或指向 wa.me / api.whatsapp.com 的連結
  document.addEventListener("click", function (event) {
    var link = event.target.closest('a[data-track="whatsapp_click"], a[href*="wa.me"], a[href*="whatsapp.com"]');
    if (!link) return;
    pushWhatsAppClickEvent(link);
  });

  // 手機版漢堡選單切換
  document.addEventListener("DOMContentLoaded", function () {
    var toggleBtn = document.querySelector(".menu-toggle");
    var nav = document.querySelector(".site-nav");
    if (toggleBtn && nav) {
      toggleBtn.addEventListener("click", function () {
        var expanded = toggleBtn.getAttribute("aria-expanded") === "true";
        toggleBtn.setAttribute("aria-expanded", String(!expanded));
        nav.classList.toggle("is-open");
      });
    }
  });
})();
