/* =====================================================================
 * Exotic Ragdoll HK 異國布偶島 — 實時香港獸醫診所地圖引擎 (js/vet-map.js)
 * 功能：
 *  1. 依香港實時時間 (Asia/Hong_Kong) 計算每間診所「營業中」或「休息中」
 *  2. 區域篩選（全部 / 香港島 / 九龍 / 新界）+ 關鍵字搜尋
 *  3. 左側列表排序：所有「營業中」（綠點）永遠排於「休息中」（紅點）之上
 *  4. 右側 OpenStreetMap (Leaflet) 以綠色／紅色 Pin 顯示全部結果
 *  5. 地圖 Zoom In / Zoom Out / 拖曳移動時，左側列表即時同步地圖可視範圍
 * ===================================================================== */

(function () {
  "use strict";

  var HK_TIMEZONE = "Asia/Hong_Kong";
  var WEEKDAY_ZH = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"];

  var REGION_BOUNDS = {
    "全部": [[22.21, 113.92], [22.52, 114.29]],
    "香港島": [[22.21, 114.12], [22.30, 114.25]],
    "九龍": [[22.29, 114.13], [22.35, 114.24]],
    "新界": [[22.23, 113.93], [22.52, 114.29]]
  };

  var map;
  var markersLayer;
  var markerById = {};
  var selectedClinicId = null;
  var clinics = Array.isArray(window.VET_CLINICS_DATA) ? window.VET_CLINICS_DATA : [];

  var regionSelect = document.getElementById("regionFilter");
  var searchInput = document.getElementById("clinicSearch");
  var listContainer = document.getElementById("clinicList");
  var clockEl = document.getElementById("hkClock");
  var openCountEl = document.getElementById("openCount");
  var closedCountEl = document.getElementById("closedCount");
  var viewportSummaryEl = document.getElementById("viewportSummary");

  /**
   * 取得香港即時時間（UTC+8，Asia/Hong_Kong）
   */
  function getHongKongNow() {
    var now = new Date();
    var formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: HK_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
    var parts = {};
    formatter.formatToParts(now).forEach(function (p) {
      parts[p.type] = p.value;
    });
    var wdMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    var dayOfWeek = wdMap[parts.weekday] !== undefined ? wdMap[parts.weekday] : now.getDay();
    var hour = parseInt(parts.hour, 10) % 24;
    var minute = parseInt(parts.minute, 10);
    return {
      year: parts.year,
      month: parts.month,
      day: parts.day,
      dayOfWeek: dayOfWeek,
      weekdayZh: WEEKDAY_ZH[dayOfWeek],
      hour: hour,
      minute: minute,
      totalMinutes: hour * 60 + minute,
      displayText:
        parts.year + "年" + parseInt(parts.month, 10) + "月" + parseInt(parts.day, 10) + "日（" +
        WEEKDAY_ZH[dayOfWeek] + "）" + String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0")
    };
  }

  /**
   * 判斷診所於當下香港時間是否營業中
   */
  function isClinicOpenNow(clinic, hkNow) {
    var sched = clinic.schedule;
    if (!sched || sched.permanentlyClosed || sched.unverified) {
      return false;
    }
    if (sched.is24h) {
      return true;
    }
    var intervals = sched.days && sched.days[String(hkNow.dayOfWeek)];
    if (!Array.isArray(intervals) || intervals.length === 0) {
      return false;
    }
    var m = hkNow.totalMinutes;
    for (var i = 0; i < intervals.length; i++) {
      var start = intervals[i][0];
      var end = intervals[i][1];
      if (m >= start && m < end) {
        return true;
      }
    }
    return false;
  }

  /**
   * 建立綠色／紅色 SVG 地圖 Pin 圖示
   */
  function createPinIcon(isOpen, isSelected) {
    var fill = isOpen ? "#1F9D55" : "#D93025";
    var stroke = isSelected ? "#2F2A26" : "#FFFFFF";
    var size = isSelected ? 34 : 26;
    var height = isSelected ? 44 : 34;

    var svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + height + '" viewBox="0 0 28 36">' +
      '<path d="M14 1.5C7.1 1.5 1.5 7.1 1.5 14c0 9.4 12.5 20.5 12.5 20.5S26.5 23.4 26.5 14C26.5 7.1 20.9 1.5 14 1.5z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="2.2"/>' +
      '<circle cx="14" cy="13.5" r="5" fill="#FFFFFF"/>' +
      "</svg>";

    return L.divIcon({
      className: "vet-pin-icon",
      html: svg,
      iconSize: [size, height],
      iconAnchor: [size / 2, height],
      popupAnchor: [0, -height + 4]
    });
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * 篩選符合「區域下拉選單 + 關鍵字」的診所，並計算即時營業狀態
   */
  function getFilteredClinics(hkNow) {
    var region = regionSelect ? regionSelect.value : "全部";
    var keyword = searchInput ? searchInput.value.trim().toLowerCase() : "";

    var matched = clinics.filter(function (c) {
      if (region !== "全部" && c.region !== region) return false;
      if (keyword) {
        var haystack = (c.nameZh + " " + c.nameEn + " " + c.district + " " + c.address).toLowerCase();
        if (haystack.indexOf(keyword) === -1) return false;
      }
      return true;
    }).map(function (c) {
      return Object.assign({}, c, { isOpen: isClinicOpenNow(c, hkNow) });
    });

    // 排序規則：所有「營業中」排於「休息中」之上；同狀態按原本順序
    matched.sort(function (a, b) {
      if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
      return a.id - b.id;
    });

    return matched;
  }

  /**
   * 更新地圖上的所有 Pin（先放紅點，再放綠點使綠點浮於較上層）
   */
  function renderMarkers(filteredClinics) {
    markersLayer.clearLayers();
    markerById = {};

    // 先加休息中（紅點），後加營業中（綠點），確保營業中較易點選
    var orderedForMap = filteredClinics.slice().sort(function (a, b) {
      if (a.isOpen !== b.isOpen) return a.isOpen ? 1 : -1;
      return a.id - b.id;
    });

    orderedForMap.forEach(function (clinic) {
      var statusBadgeHtml = clinic.isOpen
        ? '<span class="status-badge status-open"><span class="dot dot-open"></span>營業中</span>'
        : '<span class="status-badge status-closed"><span class="dot dot-closed"></span>休息中</span>';

      var telHtml = clinic.telHref
        ? '<a href="tel:+852' + escapeHtml(clinic.telHref) + '">' + escapeHtml(clinic.phone) + "</a>"
        : escapeHtml(clinic.phone);

      var popupHtml =
        '<div class="popup-title">' + escapeHtml(clinic.nameZh) + "</div>" +
        '<div class="popup-en">' + escapeHtml(clinic.nameEn) + "</div>" +
        '<div style="margin-bottom:8px;">' + statusBadgeHtml + "</div>" +
        '<div class="popup-row"><strong>地址：</strong>' + escapeHtml(clinic.address) + "</div>" +
        '<div class="popup-row"><strong>電話：</strong>' + telHtml + "</div>" +
        '<div class="popup-row"><strong>營業時間：</strong>' + escapeHtml(clinic.hoursText) + "</div>";

      var marker = L.marker([clinic.lat, clinic.lng], {
        icon: createPinIcon(clinic.isOpen, clinic.id === selectedClinicId)
      });

      marker.bindPopup(popupHtml, { maxWidth: 300 });
      marker.on("click", function () {
        selectedClinicId = clinic.id;
        highlightCardInList(clinic.id);
      });

      marker.addTo(markersLayer);
      markerById[clinic.id] = marker;
    });
  }

  function highlightCardInList(clinicId) {
    var cards = listContainer.querySelectorAll(".clinic-card");
    cards.forEach(function (card) {
      var match = Number(card.getAttribute("data-id")) === clinicId;
      card.classList.toggle("is-selected", match);
      if (match) {
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
  }

  /**
   * 依地圖目前可視範圍 (map.getBounds()) 同步渲染左側診所列表
   */
  function syncLeftListWithMapBounds(filteredClinics) {
    var bounds = map.getBounds();
    var inView = filteredClinics.filter(function (c) {
      return bounds.contains([c.lat, c.lng]);
    });

    // 確保排序：營業中全部在休息中之上
    inView.sort(function (a, b) {
      if (a.isOpen !== b.isOpen) return a.isOpen ? -1 : 1;
      return a.id - b.id;
    });

    var openCount = 0;
    var closedCount = 0;
    inView.forEach(function (c) {
      if (c.isOpen) openCount++;
      else closedCount++;
    });

    if (openCountEl) openCountEl.textContent = "營業中 " + openCount + " 間";
    if (closedCountEl) closedCountEl.textContent = "休息中 " + closedCount + " 間";
    if (viewportSummaryEl) {
      viewportSummaryEl.textContent =
        "地圖範圍內顯示 " + inView.length + " 間（篩選總數 " + filteredClinics.length + " 間）";
    }

    if (inView.length === 0) {
      listContainer.innerHTML =
        '<div class="vet-empty">' +
        "<p><strong>目前地圖範圍內未有符合條件的獸醫診所</strong></p>" +
        "<p>請縮小地圖（Zoom Out）、移動地圖位置，或切換上方區域篩選。</p>" +
        "</div>";
      return;
    }

    var fragment = document.createDocumentFragment();

    inView.forEach(function (clinic) {
      var card = document.createElement("article");
      card.className = "clinic-card" + (clinic.id === selectedClinicId ? " is-selected" : "");
      card.setAttribute("data-id", String(clinic.id));

      var badgeHtml = clinic.isOpen
        ? '<span class="status-badge status-open"><span class="dot dot-open"></span>營業中</span>'
        : '<span class="status-badge status-closed"><span class="dot dot-closed"></span>休息中</span>';

      var telLink = clinic.telHref
        ? '<a href="tel:+852' + escapeHtml(clinic.telHref) + '" onclick="event.stopPropagation()">' + escapeHtml(clinic.phone) + "</a>"
        : escapeHtml(clinic.phone);

      var sourceHtml = clinic.sourceUrl
        ? '<a class="clinic-action-link" href="' + escapeHtml(clinic.sourceUrl) + '" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">查看官方資料</a>'
        : "";

      var waMatch = clinic.phone.match(/WhatsApp[：:]\s*([0-9\s]{8,10})/i) || clinic.notes.match(/WhatsApp[：:\s]*([0-9\s]{8,10})/i);
      var waHtml = "";
      if (waMatch) {
        var waNum = waMatch[1].replace(/\s+/g, "");
        waHtml =
          '<a class="clinic-action-link" href="https://wa.me/852' + escapeHtml(waNum) + '" target="_blank" rel="noopener noreferrer" ' +
          'data-track="whatsapp_click" data-location="vet_map_card" data-clinic="' + escapeHtml(clinic.nameZh) + '" onclick="event.stopPropagation()">WhatsApp 查詢</a>';
      }

      card.innerHTML =
        '<div class="clinic-card-top">' +
          '<div class="clinic-names">' +
            '<h3 class="clinic-zh">' + escapeHtml(clinic.nameZh) + "</h3>" +
            '<p class="clinic-en">' + escapeHtml(clinic.nameEn) + "</p>" +
          "</div>" +
          badgeHtml +
        "</div>" +
        '<ul class="clinic-meta-list">' +
          '<li><span class="meta-label">地區：</span><span>' + escapeHtml(clinic.district) + "</span></li>" +
          '<li><span class="meta-label">地址：</span><span>' + escapeHtml(clinic.address) + "</span></li>" +
          '<li><span class="meta-label">電話：</span><span>' + telLink + "</span></li>" +
          '<li><span class="meta-label">營業時間：</span><span>' + escapeHtml(clinic.hoursText) + "</span></li>" +
        "</ul>" +
        (clinic.notes ? '<p class="clinic-note">備註：' + escapeHtml(clinic.notes) + "</p>" : "") +
        '<div class="clinic-actions">' + sourceHtml + waHtml + "</div>";

      card.addEventListener("click", function () {
        selectedClinicId = clinic.id;
        highlightCardInList(clinic.id);
        var marker = markerById[clinic.id];
        if (marker) {
          map.setView([clinic.lat, clinic.lng], Math.max(map.getZoom(), 15), { animate: true });
          marker.openPopup();
        }
      });

      fragment.appendChild(card);
    });

    listContainer.innerHTML = "";
    listContainer.appendChild(fragment);
  }

  var currentFiltered = [];

  function refreshAll(fitToRegion) {
    var hkNow = getHongKongNow();
    if (clockEl) {
      clockEl.textContent = "香港實時時間：" + hkNow.displayText;
    }

    currentFiltered = getFilteredClinics(hkNow);
    renderMarkers(currentFiltered);

    if (fitToRegion) {
      var region = regionSelect ? regionSelect.value : "全部";
      if (currentFiltered.length > 0 && searchInput && searchInput.value.trim()) {
        var latLngs = currentFiltered.map(function (c) { return [c.lat, c.lng]; });
        map.fitBounds(L.latLngBounds(latLngs).pad(0.15), { maxZoom: 15 });
      } else {
        var b = REGION_BOUNDS[region] || REGION_BOUNDS["全部"];
        map.fitBounds(b, { padding: [20, 20] });
      }
    }

    syncLeftListWithMapBounds(currentFiltered);
  }

  function initMap() {
    var mapEl = document.getElementById("vetMap");
    if (!mapEl || typeof L === "undefined") return;

    map = L.map("vetMap", {
      center: [22.33, 114.15],
      zoom: 11,
      zoomControl: true
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'
    }).addTo(map);

    markersLayer = L.layerGroup().addTo(map);

    // 地圖縮放或拖曳時，即時同步左側列表
    map.on("moveend zoomend", function () {
      syncLeftListWithMapBounds(currentFiltered);
    });

    if (regionSelect) {
      regionSelect.addEventListener("change", function () {
        selectedClinicId = null;
        refreshAll(true);
      });
    }

    if (searchInput) {
      var timer = null;
      searchInput.addEventListener("input", function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
          refreshAll(true);
        }, 220);
      });
    }

    refreshAll(true);

    // 每 60 秒自動更新香港時間及營業狀態
    setInterval(function () {
      refreshAll(false);
    }, 60000);
  }

  document.addEventListener("DOMContentLoaded", initMap);
})();
