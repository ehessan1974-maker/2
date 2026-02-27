import { calculateItemTotals } from "./invoice.math.js";

class PharmacyInvoice {
updateRow(row, item, activeField = null) {

  row.querySelectorAll("input").forEach(input => {

    const field = input.dataset.field;

    // إذا لم يكن للحقل data-field (بعض readonly القديمة)
    if (!field) return;

    // 👑 لا نلمس الحقل الذي يكتب فيه المستخدم
    if (field === activeField) return;

    // تحديث القيمة من العنصر
    input.value =
      item[field] !== undefined && item[field] !== null
        ? item[field]
        : "";
  });

}


////////////////////////////////////////////////
async saveInvoice() {
console.log("SAVE FUNCTION CALLED");
  const payload = {
    header: {
      invoiceNumber: document.getElementById("invoice-number").value,
      from: document.getElementById("من").value,
      to: document.getElementById("buyer-name").value,
      date: document.getElementById("invoice-date").value,
      time: document.getElementById("invoice-time").value,
      user: document.getElementById("invoice-user").value
    },
    items: this.items
  };

  try {
    const response = await fetch("/save_invoice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (response.ok && result.status === "success") {
      alert("تم حفظ الفاتورة بنجاح");

      this.initInvoiceNumberCombo();
      this.isLoadingOldInvoice = false;
      this.items = [];
      this.addEmptyRow();
      this.setNewInvoiceState({ updateDateTime: true });
      this.updateTotals();

 window.location.reload(); // إعادة تحميل الصفحة بدون تفريغ الكاش
// window.location.reload(true); // إعادة تحميل الصفحة وتفريغ الكاش = true
//loadMedicinesFromServer(); // إعادة تحميل بيانات الأدوية من السيرفر بعد حفظ الفاتورة
// تحديث جدول المبيعات فوراً
  loadSalesTable();

} else {
      alert("فشل حفظ الفاتورة: " + result.message);
    }

  } catch (error) {
    console.error("خطأ أثناء حفظ الفاتورة:", error);
    // alert("حدث خطأ أثناء حفظ الفاتورة");
    alert("حدث خطأ أثناء حفظ الفاتورة: " + error.message);
  }
}

////////////////////////////////////////
  constructor() {
    this.items = [];
    this.currency = "SYP";
    this.stockDecreased = false;
    this.isLoadingOldInvoice = false;

    // تحميل أرقام الفواتير أولاً (ومنها يتم توليد الفاتورة الجديدة)
    this.initInvoiceNumberCombo();

    this.bindUI();

// ────────────────────────────────────────────────
// Enter في أي حقل داخل الجدول = إضافة سطر جديد إذا كان السطر الحالي آخر سطر
// ────────────────────────────────────────────────
document.getElementById("items-tbody").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;

  const input = e.target;
  if (input.tagName !== "INPUT") return;

  // استثناء خانة المادة → دع autocomplete يتعامل مع Enter
  if (input.classList.contains("material-input")) {
    return; // لا تمنع الـ default هنا
  }

  e.preventDefault(); // منع أي سلوك افتراضي (مثل إرسال فورم)

  const currentRow = input.closest("tr");
  if (!currentRow) return;

  const tbody = currentRow.parentElement;
  const rows = Array.from(tbody.children); // أو querySelectorAll("tr")
  const isLastRow = currentRow === rows[rows.length - 1];

  if (isLastRow) {
    this.addEmptyRow();

    // نقل الفوكس إلى خانة المادة في السطر الجديد
    setTimeout(() => {
      const newRow = tbody.lastElementChild;
      if (!newRow) return;

      const materialInput = newRow.querySelector(".material-input");
      if (materialInput) {
        materialInput.focus();
        // اختياري: materialInput.select();  ← إذا أردت تحديد النص
      }
    }, 60); // وقت كافٍ لإكمال الـ render
  }
  // إذا لم يكن آخر سطر → لا نفعل شيئاً (Enter لا يفعل شيئاً)
});


    this.addEmptyRow();
    this.updateDate();
  }

  /* =========================
     ⭐ الحالة المركزية لفاتورة جديدة
  ========================= */
  setNewInvoiceState({ updateDateTime = true } = {}) {
    const now = new Date();

     // ⭐ القيم الافتراضية
     document.getElementById("من").value = "صيدلية إحسان العبد الله";
     document.getElementById("buyer-name").value = "فاتورة نقدية";

    if (updateDateTime) {
      document.getElementById("invoice-date").value =
        this.formatDateToArabic(now);

      document.getElementById("invoice-time").value =
        this.formatTimeToArabic(now);
    }

    this.isLoadingOldInvoice = false;
    this.updateInvoiceNumber();
  }

  /* =========================
     تحميل Combo أرقام الفواتير
  ========================= */
  initInvoiceNumberCombo() {
    fetch("/invoices_numbers")
      .then(res => res.json())
      .then(numbers => {
        if (!Array.isArray(numbers)) numbers = [];

        const select = document.getElementById("invoice-number");
        select.innerHTML = "";

        const newOption = document.createElement("option");
        newOption.value = "فاتورة جديدة";
        newOption.textContent = "فاتورة جديدة";
        select.appendChild(newOption);

        numbers.forEach(num => {
          const opt = document.createElement("option");
          opt.value = num;
          opt.textContent = num;
          select.appendChild(opt);
        });

        select.value = "فاتورة جديدة";

        // ⭐ النقطة الذهبية
        this.setNewInvoiceState();
      });

    this.bindInvoiceNumberChange();
  }

  bindInvoiceNumberChange() {
    document
      .getElementById("invoice-number")
      .addEventListener("change", e => {

        if (e.target.value === "فاتورة جديدة") {
          this.items = [];
          this.addEmptyRow();
          this.setNewInvoiceState();
          this.updateTotals();
          return;
        }

        this.loadInvoice(e.target.value);
      });
  }
//////////////////////////////

//////////////////////////////
  /* =========================
     تحميل فاتورة قديمة
  ========================= */
  loadInvoice(invoiceNumber) {
    this.isLoadingOldInvoice = true;

    fetch(`/invoice?number=${encodeURIComponent(invoiceNumber)}`)
      .then(res => res.json())
      .then(data => {
        if (!data.header) return;

        document.getElementById("invoice-user").value = data.header.user || "";
        document.getElementById("من").value = data.header.from || "";
        document.getElementById("buyer-name").value = data.header.to || "";
        document.getElementById("invoice-date").value = data.header.date || "";
        document.getElementById("invoice-time").value = data.header.time || "";
        document.getElementById("invoice-number").value =
          data.header.invoiceNumber || "";

this.items = data.items.map(it => {

  const item = this.getEmptyItem();

  // ✅ فقط الحقول الموجودة في جدول مبيعات
  item.name            = it.name || "";
  item.quantity        = it.quantity || 0;
  item.sellPrice       = it.sellPrice || 0;
  item.discountPercent = it.discountPercent || 0;
  item.batchNo         = it.batchNo || "";

  // ❌ لا نضع أي قيمة محسوبة يدوياً
  item.receivedAmount = "";
/////////////////////////////////////////
// 👑 استرجاع التكلفة من MEDICINES
  const med = MEDICINES[item.name];

  if (med) {
    item.cost = med.cost || 0;
  }
/////////////////////////////////////////
  // 🔥 إعادة الحساب بالكامل من المحرك الموحد
  Object.assign(item, calculateItemTotals(item, "discountPercent"));

  return item;
});


        this.renderTable();
        this.updateTotals();
      });
  }

  /* =========================
     رقم الفاتورة
  ========================= */
updateInvoiceNumber() {

  const select = document.getElementById("invoice-number");

//   ❌ فقط إذا كنا فعلاً على فاتورة قديمة
  if (select.value !== "فاتورة جديدة" && this.isLoadingOldInvoice) return;

  const date = document.getElementById("invoice-date").value;
  const time = document.getElementById("invoice-time").value;
  const buyer =
    document.getElementById("buyer-name").value.trim() || "فاتورة نقدية";

  const newNumber = `${buyer} ${date} ${time}`;

  const firstOption = select.options[0];

  if (firstOption) {
    firstOption.value = newNumber;
    firstOption.textContent = newNumber;
    select.value = newNumber;
  }
}

//////////////////////////////
  /* =========================
     أدوات مساعدة
  ========================= */
  formatDateToArabic(date) {
    const d = date.getDate().toString().padStart(2, "0");
    const m = (date.getMonth() + 1).toString().padStart(2, "0");
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
  }

  formatTimeToArabic(date) {
    let h = date.getHours();
    const min = date.getMinutes().toString().padStart(2, "0");
    const sec = date.getSeconds().toString().padStart(2, "0");
    const p = h >= 12 ? "م" : "ص";
    h = h % 12 || 12;
    return `${h.toString().padStart(2, "0")}:${min}:${sec} ${p}`;
  }

bindUI() {
// document.getElementById("addRowBtn").onclick = () => {
console.log("saveInvoiceBtn:", document.getElementById("saveInvoiceBtn"));
const addBtn = document.getElementById("addRowBtn");
if (addBtn) {
    addBtn.onclick = () => {

  // إذا وجدنا سطر فارغ، ننتقل إليه
  if (!focusExistingEmptyRow()) {
    // لا يوجد سطر فارغ → أضف سطر جديد
    this.addEmptyRow();

    setTimeout(() => {
      const tbody = document.getElementById("items-tbody");
      const newRow = tbody.lastElementChild;
      const materialInput = newRow?.querySelector(".material-input");
      if (materialInput) materialInput.focus();
    }, 50);
  }
};

  document.getElementById("calculate-btn").onclick = () => this.updateTotals();
  document.getElementById("print-btn").onclick = () => window.print();
  document.getElementById("saveInvoiceBtn").onclick = () => this.saveInvoice();

  ["invoice-date", "invoice-time", "buyer-name"].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener("input", () => this.updateInvoiceNumber());
    el.addEventListener("change", () => this.updateInvoiceNumber());
  });
////////////////////////////////////////

// =====================
// التنقل بين الحقول بالأسهم و Enter (RTL)
// =====================
// document.addEventListener("keydown", (e) => {
const tbody = document.getElementById("items-tbody");
tbody.addEventListener("keydown", e => {

    const active = document.activeElement;
    const row = active.closest("tr");
    if (!row) return;

    const fields = Array.from(row.querySelectorAll("input, select, textarea"));
    const colIndex = fields.indexOf(active);
    let target = null;

    switch(e.key) {
        case "ArrowRight":  // في RTL، نعتبر السهم يمين ينتقل للخانة السابقة
            if (colIndex > 0) target = fields[colIndex - 1];
            break;
        case "ArrowLeft":   // في RTL، السهم يسار ينتقل للخانة التالية
            if (colIndex < fields.length - 1) target = fields[colIndex + 1];
            break;
        case "ArrowDown":
            const nextRow = row.nextElementSibling;
            if (nextRow) {
                const nextFields = Array.from(nextRow.querySelectorAll("input, select, textarea"));
                target = nextFields[colIndex] || nextFields[nextFields.length - 1];
            }
            break;
        case "ArrowUp":
            const prevRow = row.previousElementSibling;
            if (prevRow) {
                const prevFields = Array.from(prevRow.querySelectorAll("input, select, textarea"));
                target = prevFields[colIndex] || prevFields[prevFields.length - 1];
            }
            break;
        case "Enter":
            if (colIndex < fields.length - 1) {
                target = fields[colIndex + 1];
            } else {
                const nextRowEnter = row.nextElementSibling;
                if (nextRowEnter) {
                    const nextFields = Array.from(nextRowEnter.querySelectorAll("input, select, textarea"));
                    target = nextFields[0];
                }
            }
            break;
    }

    if (target) {
        e.preventDefault();
        target.focus();
        if (target.select) target.select();
    }
});

};
///////////////////////////////////////
  }
        
    



  updateDate() {
    document.getElementById("today-date").textContent =
      new Date().toLocaleDateString("ar-SY");
  }

  /* =========================
     الجدول والحسابات
  ========================= */
  getEmptyItem() {
    return {
      name: "",
      quantity: "",
      إيصال_نسبة_الربح_إلى: "",
      sellPrice: 0,
      discountPercent: "",
      discountValue: 0,
      totalAfterDiscount: 0,
      batchNo: "",
      cost: 0,
      totalCost: 0,
      totalBeforeDiscount: 0,
      totalProfit: 0,
      receivedAmount: "",
      profitPercentReal: 0
    };
  }

  addEmptyRow() {
// console.trace("addEmptyRow called");
    this.items.push(this.getEmptyItem());
    this.renderTable();
    this.focusLastRow();
  }

  focusLastRow() {
    setTimeout(() => {
      const inputs = document.querySelectorAll(".material-input");
      if (inputs.length) inputs[inputs.length - 1].focus();
    }, 50);
  }

//applyCalculations(item) {
//  Object.assign(item, calculateItemTotals(item));
//}

///////////////////////////////////////////////////////////
renderTable() {
  const tbody = document.getElementById("items-tbody");
  tbody.innerHTML = "";

  this.items.forEach((item, index) => {
    const row = document.createElement("tr");

    row.innerHTML = `
<!--      <td class="material-cell"> -->
<!--        <input class="material-input" value="${item.name}">  -->
<!--      </td>  -->
<td class="material-cell">
  <div class="ghost-wrapper">
    <input class="material-input" value="${item.name}">
    <span class="ghost-suggestion" data-ghost=""></span>
  </div>
</td>

<td>
  <input 
    type="text"
    data-field="quantity"
    inputmode="decimal"
    value="${item.quantity ?? ""}"
  >
</td>

      <td><input type="number" data-field="receivedAmount" value="${item.receivedAmount}"></td>
      <td><input type="number" data-field="إيصال_نسبة_الربح_إلى" value="${item["إيصال_نسبة_الربح_إلى"]}"></td>
      <td><input type="number" data-field="discountPercent" value="${item.discountPercent}"></td>

<td><input readonly data-field="totalBeforeDiscount" value="${item.totalBeforeDiscount}"></td>
<td><input readonly data-field="batchNo" value="${item.batchNo}"></td>
<td><input readonly data-field="discountValue" value="${item.discountValue}"></td>
<td><input readonly data-field="sellPrice" value="${item.sellPrice}"></td>
<td><input readonly data-field="totalAfterDiscount" value="${item.totalAfterDiscount}"></td>
<td><input readonly data-field="profitPercentReal" value="${item.profitPercentReal}"></td>
<td><input readonly data-field="totalProfit" value="${item.totalProfit}"></td>
<td><input readonly data-field="cost" value="${item.cost}"></td>
<td><input readonly data-field="totalCost" value="${item.totalCost}"></td>


      <td><button class="delete-row">🗑</button></td>
    `;

    tbody.appendChild(row);

    /* ⭐ ربط الأحداث – بدون منطق */
row.querySelectorAll("input[data-field]").forEach(input => {

  input.addEventListener("input", () => {

    const field = input.dataset.field;
    const item  = this.items[index];

    // ⭐ معالجة خاصة للكمية
    if (field === "quantity") {

      item.quantity = input.value; // لا نحول إلى رقم هنا
      item.receivedAmount = "";

      // لا نحسب الآن إذا كانت عملية حسابية
      if (/[+\-*/()]/.test(input.value)) {
        return;
      }

    } else {

      item[field] = input.value;

    }

    Object.assign(item, calculateItemTotals(item, field));

    this.updateRow(row, item, field);
    this.updateTotals();

  });

});




    /* 🗑 زر الحذف */
    row.querySelector(".delete-row").onclick = () => {
      if (this.items.length === 1) {
        this.items[0] = this.getEmptyItem();
      } else {
        this.items.splice(index, 1);
      }
      this.renderTable();
    };
  });

  this.updateTotals();
}
////////////////////////////


////////////////////////////////////////////////////////////////////
updateTotals() {
  let sumAfter = 0;
  let sumBefore = 0;
  let sumProfit = 0;
  let sumCost = 0;
  let sumDiscount = 0;
  let sumQty = 0;

  this.items.forEach(i => {
    sumAfter    += Number(i.totalAfterDiscount) || 0;
    sumBefore   += Number(i.totalBeforeDiscount) || 0;
    sumProfit   += Number(i.totalProfit) || 0;
    sumCost     += Number(i.totalCost) || 0;
    sumDiscount += Number(i.discountValue) || 0;
    sumQty      += Number(i.quantity) || 0;
  });

  document.getElementById("sum-after").textContent =
    sumAfter ? sumAfter.toFixed(2) : "";

  document.getElementById("sum-before").textContent =
    sumBefore.toFixed(2);

  document.getElementById("sum-profit").textContent =
    sumProfit.toFixed(2);

  document.getElementById("sum-cost").textContent =
    sumCost.toFixed(2);

  document.getElementById("sum-discount").textContent =
    sumDiscount.toFixed(2);

  document.getElementById("sum-qty").textContent =
    sumQty;
}
}



///////////////////////////////////////
// window.invoice = new PharmacyInvoice();

 if (document.readyState === "loading") {
   document.addEventListener("DOMContentLoaded", () => {
     window.invoice = new PharmacyInvoice();
   });
 } else {
   window.invoice = new PharmacyInvoice();
 }
///////////////////////////////////////

///////////////////////////////////////

///////////////////////////////////////

///////////////////////////////////////
// function focusExistingEmptyRow() {
window.focusExistingEmptyRow = function () {

  const tbody = document.getElementById("items-tbody");

  if (!tbody) return false;

  const rows = tbody.querySelectorAll("tr");

  for (const row of rows) {

    const materialInput = row.querySelector('input.material-input');

    if (materialInput && !materialInput.value.trim()) {

      materialInput.focus();
      materialInput.select();

      return true; // وجدنا سطر فارغ
    }

  }

  return false; // لا يوجد سطر فارغ
}
///////////////////////////////////////
/*
function resizeElementToText(el) {
  let value = "";

  if (el.tagName === "INPUT") {
    value = el.value || el.placeholder || "";
  } else if (el.isContentEditable) {
    value = el.textContent || el.dataset.placeholder || "";
  } else {
    value = el.textContent || "";
  }

  if (!value) {
    el.style.width = "100%"; // العودة للوضع الطبيعي إذا فارغ
    return;
  }

  const span = document.createElement("span");
  span.style.visibility = "hidden";
  span.style.position = "absolute";
  span.style.whiteSpace = "pre";
  span.style.font = window.getComputedStyle(el).font;
  span.textContent = value;

  document.body.appendChild(span);
  const neededWidth = span.offsetWidth + 12; // padding إضافي
  document.body.removeChild(span);

  el.style.width = neededWidth + "px";
}

// تطبيق على كل الخانات
const allEditableElements = document.querySelectorAll(
  'input[type="text"], input[type="number"], input[type="tel"], textarea, [contenteditable]'
);

allEditableElements.forEach(el => {
  // عند التركيز → التمدد
  el.addEventListener("focus", () => resizeElementToText(el));

  // عند الكتابة أثناء التركيز → تحديث التمدد
  el.addEventListener("input", () => {
    if (document.activeElement === el) resizeElementToText(el);
  });

  // عند الخروج من التركيز → العودة للوضع الطبيعي
  el.addEventListener("blur", () => {
    el.style.width = "100%";
  });
});
*/
function resizeElementToText(el) {
  let value = "";

  // تحديد القيمة بناءً على نوع العنصر
  if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
    value = el.value || el.placeholder || "";
  } else if (el.isContentEditable || el.tagName === "DIV" || el.tagName === "SPAN" || el.tagName === "P") {
    value = el.textContent || el.dataset.placeholder || "";
  } else {
    value = el.textContent || "";
  }

  // إذا كانت الخانة فارغة، العودة إلى الحجم الطبيعي
  if (!value) {
    el.style.width = "auto"; // إعادة الحجم الطبيعي عند المسح
    return;
  }

  // إنشاء عنصر <span> لحساب عرض النص
  const span = document.createElement("span");
  span.style.visibility = "hidden";
  span.style.position = "absolute";
  span.style.whiteSpace = "pre";
  span.style.font = window.getComputedStyle(el).font;
  span.textContent = value;

  // إضافة <span> إلى الوثيقة لحساب العرض
  document.body.appendChild(span);
  const neededWidth = span.offsetWidth + 12; // إضافة padding إضافي
  document.body.removeChild(span);

  // تحديث عرض العنصر بناءً على النص المدخل
  el.style.width = `${neededWidth}px`;
}

// تطبيق على جميع الخانات القابلة للتحرير داخل الفاتورة
const allEditableElements = document.querySelectorAll(
  '#invoice-container input[type="text"], #invoice-container input[type="number"], #invoice-container input[type="tel"], #invoice-container textarea, #invoice-container [contenteditable], #invoice-container div, #invoice-container span, #invoice-container p'
);

allEditableElements.forEach(el => {
  // عند التركيز → التمدد
  el.addEventListener("focus", () => resizeElementToText(el));

  // عند الكتابة أثناء التركيز → تحديث التمدد والتقلص
  el.addEventListener("input", () => {
    if (document.activeElement === el) resizeElementToText(el);
  });

  // عند الخروج من التركيز → العودة إلى الوضع الطبيعي
  el.addEventListener("blur", () => {
    el.style.width = "auto"; // العودة لعرض الخانة الافتراضي عند الخروج
  });
});
