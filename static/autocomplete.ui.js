let justAddedRow = false;
import { 
  bindRowSelection,
  handleEnter,
  setIndex,
  getIndex,
  resetIndex
} from "./autocomplete.select.js";
import { calculateItemTotals } from "./invoice.math.js";

// let AC_INDEX = -1;

// ─────────────────────────────
// تقييم العمليات الحسابية بأمان
// ─────────────────────────────
function safeEvaluate(expr) {

  if (!expr) return null;

  // السماح فقط بالأرقام والعمليات
  if (!/^[0-9+\-*/().\s]+$/.test(expr)) {
    return null;
  }

  try {

    const result = Function('"use strict"; return (' + expr + ')')();

    if (!isFinite(result)) return null;

//    return Number(result.toFixed(6)); // هنا تقريب إلى 6 خانات
    return result; // ← بدون toFixed

  } catch {

    return null;

  }

}

/* =========================
   البحث
========================= */
/* function searchMedicines(term) {
  if (!term) return [];
  term = term.toLowerCase();
  return Object.values(MEDICINES).filter(m =>
    m.name?.toLowerCase().includes(term)
  );
} */
///////////////////////////////

/* function searchMedicines(term) {
    if (!term) return [];  // إذا كان البحث فارغاً، إرجاع قائمة فارغة

    term = term.toLowerCase();  // تحويل الكلمة المفتاحية إلى أحرف صغيرة

    return Object.values(MEDICINES).filter(medicine => {
        // التحقق من جميع الحقول (اسم، كود، عيار، وغيرها)
        return Object.values(medicine).some(value =>
            String(value).toLowerCase().includes(term)  // البحث في الحقل الحالي
        );
    });
}
*/
 function searchMedicines(term) {
    if (!term) return [];

    const normalized = term.trim().toLowerCase();

    // نتحقق هل النص ينتهي بفراغين أو أكثر (نعتبره إشارة لـ exact code search)
    const isExactCodeSearch = /\s{2,}$/.test(term);  // فراغين أو أكثر في النهاية

    let searchWord;
    if (isExactCodeSearch) {
        // نأخذ الكلمة قبل الفراغات النهائية
        searchWord = term.replace(/\s{2,}$/, '').trim().toLowerCase();
    } else {
        searchWord = normalized;
    }

    const medicines = Object.values(MEDICINES);

    return medicines.filter(medicine => {
        const code = String(medicine.code || '').toLowerCase().trim();

        // ───────────────────────────────────────────────
        // حالة البحث المطابق للرمز فقط (عند وجود فراغين أو أكثر في النهاية)
        // ───────────────────────────────────────────────
        if (isExactCodeSearch) {
            return code === searchWord;
        }

        // ───────────────────────────────────────────────
        // البحث العادي (جزئي في كل الحقول + الرمز)
        // ───────────────────────────────────────────────
        const fields = [
            medicine.name             || '',
            medicine.company          || '',
            medicine.general          || '',
            medicine.barcode          || '',
            medicine.category         || '',
            medicine.chemical         || '',
            medicine.code             || '',
            medicine.batchNo          || ''
        ];

        const combinedText = fields
            .join(' ')
            .toLowerCase()
            .replace(/\s+/g, ' ');

        // البحث الجزئي في النص المدمج
        return combinedText.includes(searchWord) ||
               code === searchWord ||               // exact على الرمز دائماً
               code.includes(searchWord);           // جزئي على الرمز أيضاً
    });
}

/* =========================
   أدوات
========================= */
function removeAutocomplete() {
  document.querySelectorAll(".autocomplete-list").forEach(el => el.remove());
}

function updateActiveRow(list, index) {
  const rows = list.querySelectorAll(".ac-row:not(.ac-header)");
  rows.forEach((row, i) => row.classList.toggle("active", i === index));
  rows[index]?.scrollIntoView({ block: "nearest" });
}

////////////////////////////////////////

// دالة مساعدة لإضافة سطر جديد فقط إذا لم يكن هناك سطر فارغ
function addEmptyRowIfNone() {
  setTimeout(() => {
    const tbody = document.getElementById("items-tbody");
    if (!tbody) return;

    // إذا لم يوجد سطر فارغ
    const hasEmpty = Array.from(tbody.querySelectorAll("tr")).some(row => {
      const input = row.querySelector('input.material-input');
      return input && !input.value.trim();
    });

    if (!hasEmpty) {
      invoice.addEmptyRow();
    }
  }, 10); // الانتظار القصير للسماح بتحديث DOM
}
////////////////////////////////////////

function fillInvoiceRow(input, item) {

  const tr = input.closest("tr");
  if (!tr) return;

  const tbody = tr.parentElement;
  const index = [...tbody.children].indexOf(tr);

  const invItem = invoice.items[index];
  if (!invItem) return;

  // ───────── تحديث input ─────────
  input.value = item.name;
  input.dispatchEvent(new Event("input", { bubbles: true }));

  // ───────── تحديث بيانات العنصر ─────────
  invItem.name      = item.name;
  invItem.cost      = Number(item.cost) || 0;
  invItem.sellPrice = Number(item.general) || 0;
  invItem.batchNo   = item.batchNo ?? "";
  invItem.company   = item.company ?? "";
  invItem.barcode   = item.barcode ?? "";
  invItem.category  = item.category ?? "";
  invItem.chemical  = item.chemical ?? "";
  invItem.stock     = Number(item.pharmacyQty) || 0;

  const pharmacyQty = invItem.stock;

  // ───────── تحديد الكمية الافتراضية ─────────
  if (pharmacyQty >= 1) {
    invItem.quantity = 1;
  } else if (pharmacyQty > 0) {
    invItem.quantity = pharmacyQty;
  } else {
    invItem.quantity = "";
  }

  // ───────── حساب الإجماليات ─────────
  Object.assign(invItem, calculateItemTotals(invItem));

  // ───────── إعادة الرسم ─────────
  invoice.renderTable();
  invoice.updateTotals();
  removeAutocomplete();

  // ───────── التحكم بالفوكس بعد render ─────────
  setTimeout(() => {

    const tbody = document.getElementById("items-tbody");
    if (!tbody) return;

    const currentRow = tbody.children[index];
    if (!currentRow) return;

    const qtyInput =
      currentRow.querySelector('input[data-field="quantity"]');

    if (!qtyInput) return;

    // ───────── الحالة 1: ك صيدلية < 1 ─────────
    if (pharmacyQty > 0 && pharmacyQty < 1) {

      qtyInput.value = pharmacyQty;

      invItem.quantity = pharmacyQty;

      Object.assign(invItem, calculateItemTotals(invItem));

      invoice.updateRow(currentRow, invItem, "quantity");
      invoice.updateTotals();

      qtyInput.focus();
      qtyInput.select();

    }

    // ───────── الحالة 2: ك صيدلية ≥ 1 ─────────
    else if (pharmacyQty >= 1) {

      // إضافة سطر جديد مرة واحدة فقط
// إضافة سطر جديد مرة واحدة فقط إذا لم يوجد سطر فارغ
if (index === invoice.items.length - 1) {
  // محاولة التركيز على سطر فارغ موجود
  if (!focusExistingEmptyRow()) {
    // لا يوجد سطر فارغ → أضف سطر جديد
    addEmptyRowIfNone();

    setTimeout(() => {
      const tbody = document.getElementById("items-tbody");
      const newRow = tbody.lastElementChild;
      const materialInput = newRow?.querySelector(".material-input");
      if (materialInput) materialInput.focus();
    }, 30);
  }
}

    }

  }, 30);

}

////////////////////////////////////////
/* =========================
   إنشاء القائمة
========================= */
function createAutocomplete(input, matches) {


  removeAutocomplete();

  const list = document.createElement("div");
  list.className = "autocomplete-list";
  // منع فقدان focus عند الضغط بالماوس
  list.addEventListener("mousedown", e => e.preventDefault());

  list.innerHTML = `
    <div class="ac-row ac-header">
      <span>المادة</span>
      <span>الشركة</span>
      <span>التكلفة</span>
      <span>عموم</span>
      <span>ك صيدلية</span>
      <span>رقم الطبخة</span>
      <span>تاريخ الصنع</span>
      <span>تاريخ انتهاء الفعالية</span>
      <span>رمز الباركود</span>
      <span>ك مشتريات</span>
      <span>ك مبيعات</span>
      <span>التصنيف</span>
      <span>التركيب الكيميائي</span>
      <span>الرمز</span>
      <span>السعر الأساسي</span>
    </div>
  `;

matches = matches.slice(0, 50);  // ← أضف هنا قبل الـ forEach
  matches.forEach((item, i) => {
    const row = document.createElement("div");
    row.className = "ac-row ac-item";
    row.dataset.index = i;

    row.innerHTML = `
      <span>${item.name}</span>
      <span>${item.company ?? ""}</span>
      <span>${item.cost ?? 0}</span>
      <span>${item.general ?? ""}</span>
      <span>${item.pharmacyQty ?? 0}</span>
      <span>${item.batchNo ?? ""}</span>
      <span>${item.mfgDate ?? ""}</span>
      <span>${item.expDate ?? ""}</span>
      <span>${item.barcode ?? ""}</span>
      <span>${item.purchasesQty ?? 0}</span>
      <span>${item.salesQty ?? 0}</span>
      <span>${item.category ?? ""}</span>
      <span>${item.chemical ?? ""}</span>
      <span>${item.code ?? ""}</span>
      <span>${item.basePrice ?? 0}</span>
    `;


    list.appendChild(row);
  });


// قبل:
bindRowSelection(list, (index) => updateActiveRow(list, index));


/////////////////////////////////////////////
// ────────────────────────────────────────────────
// معالجة الاختيار عند الضغط بالماوس
// ────────────────────────────────────────────────
list.addEventListener("ac-select", function handleAcSelect(e) {
  const selectedIndex = e.detail.index;
  
  if (selectedIndex >= 0 && selectedIndex < matches.length) {
    
setTimeout(() => {
  fillInvoiceRow(input, matches[selectedIndex]);
}, 0);

    removeAutocomplete();
    resetIndex();
//////////////////////////////////////////////////////    
// اختياري: نقل الفوكس إلى خانة الكمية في نفس السطر
setTimeout(() => {
  const tr = input.closest("tr");
  if (tr) {
    const qtyInput = tr.querySelector('input[data-field="quantity"]');
    if (qtyInput) {
      
      // ⭐ ضبط القيمة الافتراضية
      if (!qtyInput.value || qtyInput.value.trim() === "") {
        qtyInput.value = 1;  // ← القيمة الافتراضية
      }

      qtyInput.focus();
      qtyInput.select();
    }
  }
}, 50);

  }
}, { once: true
});   // once → يُزال بعد أول استخدام لتجنب التكرار
/////////////////////////////////////////////
  input.parentElement.appendChild(list);

  // ✅ بعد الإنشاء الكامل فقط
  setIndex(0);
  updateActiveRow(list, 0);
}


/* =========================
   ربط الحقول
========================= */
let matchesMap = new WeakMap();
function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}


document.addEventListener("input", e => {
  const input = e.target;
  if (!input.classList.contains("material-input")) return;

  const matches = searchMedicines(input.value);
  matchesMap.set(input, matches);

  const ghost = input.parentElement.querySelector(".ghost-suggestion");
  if (ghost) {
    if (matches.length && input.value) {
      const suggestion = matches[0].name;
      // يظهر فقط إذا يبدأ بنفس النص
      if (suggestion.toLowerCase().startsWith(input.value.toLowerCase())) {
        ghost.textContent = suggestion;
        // ghost.dataset.ghost = suggestion;
      } else {
        ghost.textContent = "";
        // ghost.dataset.ghost = "";
      }
    } else {
      ghost.textContent = "";
      // ghost.dataset.ghost = "";
    }
  }

  // إنشاء القائمة المنسدلة
  matches.length ? createAutocomplete(input, matches) : removeAutocomplete();
});


/////////////////////////////////////////////////////

document.addEventListener("keydown", e => {

  const input = e.target;
  if (!input.classList.contains("material-input")) return;

  const matches = matchesMap.get(input) || searchMedicines(input.value);

  // مهم: لا تعتمد على وجود القائمة
  const list = input.parentElement.querySelector(".autocomplete-list");

  const rows = list?.querySelectorAll(".ac-row:not(.ac-header)") || [];

  if (e.key === "ArrowDown" && rows.length) {
    e.preventDefault();
    const next = (getIndex() + 1) % rows.length;
    setIndex(next);
    updateActiveRow(list, next);
  }

  if (e.key === "ArrowUp" && rows.length) {
    e.preventDefault();
    const prev = (getIndex() - 1 + rows.length) % rows.length;
    setIndex(prev);
    updateActiveRow(list, prev);
  }

if (e.key === "Enter") {

  e.preventDefault();
  e.stopPropagation(); // ← مهم جداً

  if (matches.length) {

    const idx = getIndex() >= 0 ? getIndex() : 0;

    const selectedItem = matches[idx];

    fillInvoiceRow(input, selectedItem);

    resetIndex();


    // ─────────────────────────────
    // تحديد السلوك حسب ك صيدلية
    // ─────────────────────────────
    const pharmacyQty = Number(selectedItem.pharmacyQty) || 0;

    const tr = input.closest("tr");
    if (!tr) return;

//    const tbody = tr.parentElement;
//    const rowIndex = Array.from(tbody.children).indexOf(tr);
const tbody = tr.closest("tbody");
if (!tbody) return;
const rowIndex = Array.from(tbody.children).indexOf(tr);

    setTimeout(() => {

      const currentRow = tbody.children[rowIndex];
      if (!currentRow) return;

      const qtyInput =
        currentRow.querySelector('input[data-field="quantity"]');

      if (!qtyInput) return;

      // الحالة 1: ك صيدلية < 1 → البقاء في الكمية
      if (pharmacyQty > 0 && pharmacyQty < 1) {

        qtyInput.focus();
        qtyInput.select();

      }

      // الحالة 2: ك صيدلية ≥ 1 → إضافة سطر جديد
else {
  addEmptyRowIfNone();
  setTimeout(() => {
    const newRow = tbody.lastElementChild;
    if (!newRow) return;
    const materialInput = newRow.querySelector(".material-input");
    if (materialInput) {
      materialInput.focus();
    }
  }, 50);
}

    }, 40);

  }

  removeAutocomplete();

}


  if (e.key === "Escape") {
    removeAutocomplete();
  }



///////////////////////////
if (e.key === "Tab") {

  const ghost = input.parentElement.querySelector(".ghost-suggestion");
  //const ghost = input.closest('.ghost-wrapper')?.querySelector('.ghost-suggestion');
  
  if (ghost && ghost.dataset.ghost) {

    e.preventDefault();

    const suggestion = ghost.dataset.ghost;

    const matches = matchesMap.get(input) || [];

    const match = matches.find(m => m.name === suggestion);

if (match) {
  fillInvoiceRow(input, match);
  addEmptyRowIfNone();
}

  }

}

//////////////////////////
/* =====================
   ALT + ArrowDown → فتح القائمة يدوياً
===================== */
if (e.altKey && e.key === "ArrowDown") {

  e.preventDefault();

  let matches;

  const term = input.value.trim();

  if (term) {
    matches = searchMedicines(term);
  } else {
    // إذا الحقل فارغ → اعرض أول 50 دواء
    matches = Object.values(MEDICINES).slice(0, 50);
  }

  matchesMap.set(input, matches);

  createAutocomplete(input, matches);

  setIndex(0);

  const list = input.parentElement.querySelector(".autocomplete-list");

  if (list) {
    updateActiveRow(list, 0);
  }

  return;
}
///////////////////////////////////////////////
// F2 → تحديد كامل النص في أي حقل داخل الجدول
// =====================
document.addEventListener("keydown", function(e) {

  if (e.key !== "F2") return;

  const input = e.target;

  // يعمل فقط على input حقيقي
  if (!(input instanceof HTMLInputElement)) return;

  // فقط داخل جدول الفاتورة
  if (!input.closest("#items-tbody")) return;

  // تجاهل readonly والمخفي
  if (input.readOnly || input.type === "hidden" || input.type === "button") return;

  e.preventDefault();

  // مهم: select بعد focus بزمن صغير
  setTimeout(() => {
    input.focus();
    input.select();
  }, 0);

});
////////////////////////////////////////////////
/* =========================
   دعم العمليات الحسابية في خانة الكمية
========================= */
/* =========================
   Quantity Smart Math Mode
========================= */

/* =========================
   دعم العمليات الحسابية في خانة الكمية
========================= */

function applyQuantityCalculation(input) {
  if (!input) return;

  const expr = input.value.trim();
  if (expr === "") return; // فارغة → لا تفعل شيء

  const tr = input.closest("tr");
  if (!tr) return;
  const tbody = tr.parentElement;
  const index = Array.from(tbody.children).indexOf(tr);
  const invItem = invoice.items[index];
  if (!invItem) return;

  // إذا لا يوجد عمليات → مجرد رقم
  if (!/[+\-*/()]/.test(expr)) {
    const numberValue = parseFloat(expr);
    if (!isNaN(numberValue)) {
      invItem.quantity = numberValue;
      Object.assign(invItem, calculateItemTotals(invItem));
      invoice.updateRow(tr, invItem, "quantity");
      invoice.updateTotals();
    }
    return; // لا تقم بأي حساب إضافي
  }

  // إذا كانت هناك عملية → الحساب
  const result = safeEvaluate(expr);
  if (result === null) return;

  invItem.quantity = result;
  Object.assign(invItem, calculateItemTotals(invItem));
  invoice.updateRow(tr, invItem, "quantity");
  invoice.updateTotals();

  requestAnimationFrame(() => {
    const newRow = tbody.children[index];
    if (!newRow) return;
    const qtyInput = newRow.querySelector('input[data-field="quantity"]');
    if (qtyInput) {
      qtyInput.value = result;
      qtyInput.focus();
      qtyInput.select();
    }
  });
}

/////////////////////////////////////

document.addEventListener("blur", function(e) {

  const input = e.target;

  if (!input.matches('input[data-field="quantity"]')) return;

  applyQuantityCalculation(input);

}, true);


// منع محو الكمية عند الضغط على Enter في خانة الكمية
document.addEventListener("keydown", function(e) {
  const input = e.target;
  if (!input.matches('input[data-field="quantity"]')) return;
  if (e.key !== "Enter") return;

  e.preventDefault();

  const expr = input.value.trim();
  const tr = input.closest("tr");
  if (!tr) return;

//  const tbody = tr.parentElement;  
//  const index = [...tbody.children].indexOf(tr);
const tbody = tr.closest("tbody");
if (!tbody) return;
const index = Array.from(tbody.children).indexOf(tr);
if (index === -1) return;


  const invItem = invoice.items[index];
  if (!invItem) return;

  let finalQty = Number(expr) || 0;

  // دعم العمليات الحسابية
  if (expr && /[+\-*/()]/.test(expr)) {
    const result = safeEvaluate(expr);
    if (result !== null) {
      finalQty = result;
      input.value = result;  // عرض النتيجة بدون تقريب
    }
  }

  invItem.quantity = finalQty;
  Object.assign(invItem, calculateItemTotals(invItem, "quantity"));
  invoice.updateRow(tr, invItem, "quantity");
  invoice.updateTotals();

  // ───────── الانتقال للسطر الفارغ أو إنشاء جديد
  if (!focusExistingEmptyRow()) {
    addEmptyRowIfNone();
    setTimeout(() => {
      const newRow = tbody.lastElementChild;
      const materialInput = newRow?.querySelector(".material-input");
      if (materialInput) materialInput.focus();
    }, 30);
  }
});

// ─────────────────────────────
// الحساب المباشر أثناء الكتابة (Smart Live Calculation)
// ─────────────────────────────
let quantityCalcTimer = null;

document.addEventListener("input", function(e) {

  const input = e.target;

  if (!input.matches('input[data-field="quantity"]')) return;

  const expr = input.value.trim();

  // لا نحسب إذا فارغة
  if (!expr) return;

  // لا نحسب إذا مجرد رقم
  if (!/[+\-*/()]/.test(expr)) return;

  clearTimeout(quantityCalcTimer);

  quantityCalcTimer = setTimeout(() => {

    const result = safeEvaluate(expr);

    if (result === null) return;

    const tr = input.closest("tr");
    if (!tr) return;

//    const tbody = tr.parentElement;
//    const index = Array.from(tbody.children).indexOf(tr);
const tbody = tr.closest("tbody");
if (!tbody) return;
const index = Array.from(tbody.children).indexOf(tr);
if (index === -1) return;


    const invItem = invoice.items[index];
    if (!invItem) return;

    invItem.quantity = result;

    Object.assign(invItem, calculateItemTotals(invItem, "quantity"));

    invoice.updateRow(tr, invItem, "quantity");
    invoice.updateTotals();

    input.value = result;

    input.focus();

  }, 400); // انتظار قصير للسماح بإكمال الكتابة

});



////////////////////////////////////
});
