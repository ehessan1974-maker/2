/* ================================
   sales.modal.js
   إدارة النموذج العائم للمبيعات
================================ */

function convertToISO(dateStr) {
  // إذا كان التاريخ بالفعل ISO
  if (dateStr.includes("-")) return dateStr;
  const parts = dateStr.split("/");
  if (parts.length !== 3) return "";
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

(function () {

  let modal, tbody, openBtn, closeBtn;
  let isLoading = false;
  let autoRefreshInterval = null;

  document.addEventListener("DOMContentLoaded", init);


function init() {
    modal    = document.getElementById("floatingModal");
    tbody    = document.querySelector("#floatingTable tbody");
    openBtn  = document.getElementById("openModalBtn");
    closeBtn = document.getElementById("closeModalBtn");
    const modalHeader = document.getElementById("floatingModalHeader"); // رأس النموذج
    const thead = document.querySelector("#floatingTable thead"); // رأس الجدول

    if (!modal || !tbody || !thead) {
      console.warn("⚠ floatingModal أو floatingTable غير موجود");
      return;
    }

    /* events */
    openBtn?.addEventListener("click", openModal);
    closeBtn?.addEventListener("click", closeModal);

    // ضغط الرأس لطي النموذج
    let isCollapsed = false; // لتتبع حالة النموذج
    modalHeader?.addEventListener("click", () => {
        if (!modal) return;

        if (isCollapsed) {
            // توسيع النموذج
            modal.style.height = "350px"; // أو أي ارتفاع تريده
            modal.style.overflow = "auto";   // ← استرجاع التمرير
            tbody.style.display = "table-row-group"; // إظهار tbody
        } else {
            // طي النموذج
            modal.style.height = "40px";
            // modal.style.overflow = "hidden";
            tbody.style.display = "none"; // إخفاء tbody
        }
        isCollapsed = !isCollapsed;
    });

    enableDrag();
    enableResize();
    restoreState();
}
  /* ================================
     RESTORE STATE
  ================================= */
  function restoreState() {
    const wasOpen = localStorage.getItem("salesModalOpen");
    if (wasOpen === "true") openModal();
  }

  /* ================================
     SEND DATE UPDATE TO SERVER
  ================================= */
  function updateDateOnServer(invoiceNo, newDate) {
    console.log("إرسال تحديث:", invoiceNo, newDate);

    return fetch("/update_invoice_date", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invoice_no: invoiceNo, date: newDate })
    })
    .then(res => {
      if(!res.ok) throw new Error("HTTP error " + res.status);
      return res.json();
    })
    .then(data => {
      console.log("رد السيرفر:", data);
      return data?.message?.includes("success");
    })
    .catch(err => {
      console.error("خطأ:", err);
      return false;
    });
  }

  /* ================================
     OPEN / CLOSE MODAL
  ================================= */
  function openModal() {
    modal.style.display = "block";
    localStorage.setItem("salesModalOpen", "true");
    loadSalesTable();
  }

  function closeModal() {
    modal.style.display = "none";
    localStorage.setItem("salesModalOpen", "false");
    stopAutoRefresh();
  }

  /* ================================
     LOAD SALES TABLE
  ================================= */
//  async function loadSalesTable() {
/* ================================
   LOAD SALES TABLE
================================ */
window.loadSalesTable = async function() {


    if (isLoading) return;
    isLoading = true;

    tbody.innerHTML = "<tr><td colspan='13'>جاري التحميل...</td></tr>";

    try {
      const response = await fetch("/api/sales");
      const data = await response.json();

      tbody.innerHTML = "";


      data.forEach((row, index) => {
        const tr = document.createElement("tr");

        // dataset لتخزين معلومات الصف
        tr.dataset.invoice = row.invoice_no ?? row.invoiceNo ?? "";
        tr.dataset.date    = row.date ?? "";


tr.innerHTML = `
    <td dir="auto">${row.item_name ?? row.name ?? ""}</td>
    <td dir="auto">${row.qty ?? row.quantity ?? ""}</td>
    <td dir="auto">${row.sale_price ?? row.sellPrice ?? ""}</td>
    <td dir="auto">${row.discount ?? ""}</td>
    <td dir="auto">${row.batch_no ?? row.batchNo ?? ""}</td>
    <td dir="auto">${row.invoice_no ?? row.invoiceNo ?? ""}</td>
    <td class="col-user" dir="auto">${row.user ?? ""}</td>
    <td class="col-from" dir="auto">${row.from_store ?? row.from ?? ""}</td>
    <td dir="auto">${row.to_store ?? row.to ?? ""}</td>
    <td dir="auto">${tr.dataset.date}</td>
    <td class="col-time" dir="auto">${row.time ?? ""}</td>
    <td class="col-check" dir="auto"><input type="checkbox"></td>
    <td class="col-index" dir="auto">${index + 1}</td>
  `;

        tbody.appendChild(tr);


        // ===============================
        // dblclick edit date
        // ===============================
        const dateCell = tr.children[9]; // عمود التاريخ
        dateCell.style.cursor = "pointer";
        dateCell.title = "دبل كليك لتعديل التاريخ";

        dateCell.addEventListener("dblclick", function () {

          const oldValue = this.textContent.trim();
          if (!oldValue) return;

          const invoiceNo = tr.dataset.invoice;
          if (!invoiceNo) return;

          if (this.querySelector("input")) return;

          const input = document.createElement("input");
          input.type = "date";
          input.value = convertToISO(oldValue);
          input.style.width = "100%";

          this.textContent = "";
          this.appendChild(input);
          input.focus();

          function saveDate() {
            const newValue = input.value;
            if (!newValue) return cancelEdit();

            dateCell.textContent = newValue;
            tr.dataset.date = newValue; // تحديث نسخة الصف المحلية

            updateDateOnServer(invoiceNo, newValue).then(success => {
              if(success){
                console.log("✅ التاريخ تم تحديثه بنجاح");
              } else {
                console.warn("⚠ فشل تحديث التاريخ في السيرفر");
                dateCell.textContent = oldValue; // ارجاع القيمة القديمة
              }
            });
          }

          function cancelEdit() {
            dateCell.textContent = oldValue;
          }

          input.addEventListener("blur", saveDate);
          input.addEventListener("keydown", e => {
            if (e.key === "Enter") saveDate();
            if (e.key === "Escape") cancelEdit();
          });

        });

        // ===============================
        // dblclick load invoice (cell only)
        // ===============================
        const invoiceCell = tr.children[5]; // عمود رقم الفاتورة
        invoiceCell.style.cursor = "pointer";
        invoiceCell.title = "دبل كليك لفتح الفاتورة";

        invoiceCell.addEventListener("dblclick", e => {
          e.stopPropagation();
          const invoiceNo = this.textContent.trim();
          if (!invoiceNo) return;

          const invoiceSelect = document.getElementById("invoice-number");
          if (!invoiceSelect) return;

          invoiceSelect.value = invoiceNo;
          invoiceSelect.dispatchEvent(new Event("change", { bubbles: true }));
          closeModal();
        });

      });

      console.log("✔ loaded:", data.length);
    }
    catch (err) {
      console.error("❌ load error:", err);
      tbody.innerHTML = "<tr><td colspan='13'>خطأ في التحميل</td></tr>";
    }

    isLoading = false;
  }

  /* ================================
     DRAG SUPPORT
  ================================= */
  function enableDrag() {
    const header = document.getElementById("floatingModalHeader");
    if (!header) return;

    let isDragging = false, offsetX = 0, offsetY = 0;

    header.addEventListener("mousedown", e => {
      isDragging = true;
      offsetX = e.clientX - modal.offsetLeft;
      offsetY = e.clientY - modal.offsetTop;
      document.body.style.userSelect = "none";
    });

    document.addEventListener("mousemove", e => {
      if (!isDragging) return;
      modal.style.left = (e.clientX - offsetX) + "px";
      modal.style.top  = (e.clientY - offsetY) + "px";
    });

    document.addEventListener("mouseup", () => {
      isDragging = false;
      document.body.style.userSelect = "auto";
    });

  }

  /* ================================
     RESIZE SUPPORT
  ================================= */
  function enableResize() {
    const handleRight  = modal.querySelector(".resize-right");
    const handleLeft   = modal.querySelector(".resize-left");
    const handleTop    = modal.querySelector(".resize-top");
    const handleBottom = modal.querySelector(".resize-bottom");

    let isResizing = false, side, startX, startY, startWidth, startHeight, startLeft, startTop;

    function startResize(e, resizeSide) {
      isResizing = true;
      side = resizeSide;
      startX = e.clientX;
      startY = e.clientY;
      startWidth = modal.offsetWidth;
      startHeight = modal.offsetHeight;
      startLeft = modal.offsetLeft;
      startTop = modal.offsetTop;
    }

    handleRight?.addEventListener("mousedown", e => startResize(e, "right"));
    handleLeft?.addEventListener("mousedown", e => startResize(e, "left"));
    handleTop?.addEventListener("mousedown", e => startResize(e, "top"));
    handleBottom?.addEventListener("mousedown", e => startResize(e, "bottom"));

    document.addEventListener("mousemove", e => {
      if (!isResizing) return;
      if (side === "right") modal.style.width  = startWidth + (e.clientX - startX) + "px";
      if (side === "left")  { const dx = e.clientX - startX; modal.style.width = startWidth - dx + "px"; modal.style.left = startLeft + dx + "px"; }
      if (side === "bottom") modal.style.height = startHeight + (e.clientY - startY) + "px";
      if (side === "top")    { const dy = e.clientY - startY; modal.style.height = startHeight - dy + "px"; modal.style.top = startTop + dy + "px"; }
    });

    document.addEventListener("mouseup", () => { isResizing = false; });
  }

  /* ================================
     AUTO REFRESH
  ================================= */
  function startAutoRefresh() {
    stopAutoRefresh();
    autoRefreshInterval = setInterval(() => {
      if (modal.style.display === "block") loadSalesTable();
    }, 5000);
  }

  function stopAutoRefresh() {
    if (!autoRefreshInterval) return;
    clearInterval(autoRefreshInterval);
    autoRefreshInterval = null;
  }

//////////////////////////////////
  /* ================================
     GLOBAL ACCESS
  ================================= */
  window.openSalesModal = openModal;
  window.closeSalesModal = closeModal;

})();