# from flask import Flask, jsonify, request, render_template
# import pyodbc
# import os

# app = Flask(__name__)

from flask import Flask, jsonify, request, render_template
import pyodbc
from datetime import datetime
import os
import logging

logging.basicConfig(level=logging.DEBUG)

app = Flask(__name__)


#----------------------------------------------------
# DB_PATH = r"D:\PharmacyInvoice\mymdb.accdb"
import os

# المسار النسبي داخل المشروع
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "data", "mymdb.accdb")

# أو دع المستخدم يحدد المسار بنفسه عبر متغير بيئي
DB_PATH = os.getenv("DB_PATH", os.path.join(BASE_DIR, "mymdb.accdb"))

def get_conn():
    return pyodbc.connect(
        r"Driver={Microsoft Access Driver (*.mdb, *.accdb)};"
        rf"DBQ={DB_PATH};"
    )
#----------------------------------------------------
# قاعدة البيانات الثانية (لتحديث جدول ك صيدلية)
DB_PATH_2 = r"E:\فاتورة مبيعات.accdb"

def get_conn2():
    return pyodbc.connect(
        r"Driver={Microsoft Access Driver (*.mdb, *.accdb)};"
        rf"DBQ={DB_PATH_2};"
    )
def run_query1():
    try:
        conn = get_conn2()
        cursor = conn.cursor()

        # تفريغ الجدول
        cursor.execute("DELETE FROM [جدول ك صيدلية]")

        # تشغيل الاستعلام المحفوظ
        cursor.execute("EXECUTE تحديث")

        conn.commit()

        cursor.close()
        conn.close()

        print("✔ تم تحديث جدول ك صيدلية بنجاح")
        return True

    except Exception as e:
        print("❌ خطأ run_query1:", e)
        return False

# ---------------------------------------------------------
@app.route("/update_invoice_date", methods=["POST"])
def update_invoice_date():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"error": "No data sent"}), 400

        invoice_no = data.get("invoice_no")
        item_name = data.get("name")
        old_date_str = data.get("old_date")  # التاريخ القديم
        new_date_str = data.get("new_date")  # التاريخ الجديد

        if not invoice_no or not item_name or not old_date_str or not new_date_str:
            return jsonify({"error": "Missing fields"}), 400

        # تحويل التاريخ
        try:
            old_date = datetime.strptime(old_date_str, "%Y-%m-%d").date()
            new_date = datetime.strptime(new_date_str, "%Y-%m-%d").date()
        except ValueError:
            return jsonify({"error": "Invalid date format"}), 400

        # الاتصال بقاعدة البيانات
        conn = get_conn()  # أو get_conn2() إذا كانت قاعدة أخرى
        cursor = conn.cursor()

        # تحديث التاريخ فقط بناءً على رقم الفاتورة، المادة، والتاريخ القديم
        cursor.execute("""
            UPDATE مبيعات
            SET التاريخ = ?
            WHERE [رقم الفاتورة] = ? AND المادة = ? AND التاريخ = ?
        """, (new_date, invoice_no, item_name, old_date))

        # التأكد من أنه تم تحديث السطر
        if cursor.rowcount == 0:
            return jsonify({"error": "No matching record found"}), 404

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({"message": "Invoice date updated successfully"}), 200

    except Exception as e:
        print("🔥 خطأ update_invoice_date:", e)
        return jsonify({"error": str(e)}), 500
# ---------------------------------------------------------
@app.route("/")
def index():
    # تحقق من النظام الأساسي
    if os.name == 'nt':  # إذا كان النظام Windows
        machine_name = os.environ.get('COMPUTERNAME', 'Unknown')
        user_name = os.environ.get('USERNAME', 'Unknown')  # اسم المستخدم في Windows
    else:  # إذا كنا في Linux أو Mac
        machine_name = os.uname().nodename
        user_name = os.getlogin()  # اسم المستخدم في Linux/Mac

# دمج اسم المستخدم واسم الجهاز معًا
    user_computer_info = f"{user_name} from : {machine_name}"

    # تمرير البيانات إلى القالب
    return render_template("index.html", user_computer_info=user_computer_info)

# ---------------------------------------------------------
@app.route("/medicines")
def get_medicines():
    try:
        conn = get_conn()
        cur = conn.cursor()

        cur.execute("""
            SELECT
                [المادة],
                [الشركة],
                [التكلفة],
                [عموم],
                [ك صيدلية],
                [رقم الطبخة],
                [تاريخ الصنع],
                [تاريخ انتهاء الفعالية],
                [رمز الباركود],
                [ك مشتريات],
                [ك مبيعات],
                [التصنيف],
                [التركيب الكيميائي],
                [الرمز],
                [السعر الأساسي]
            FROM [جدول ك صيدلية]
        """)

        rows = cur.fetchall()

        data = []
        for r in rows:
            data.append({
    "name": r[0],
    "company": r[1],
    "cost": float(r[2] or 0),          # مزدوج
    "general": int(r[3] or 0),         # ✔ عدد صحيح طويل
    "stock": float(r[4] or 0),         # مزدوج
    "batch_no": r[5],
    # ✅ تاريخ فقط بدون وقت
    "mfg_date": r[6].strftime("%Y/%m/%d") if r[6] else "",
    "exp_date": r[7].strftime("%Y/%m/%d") if r[7] else "",
    "barcode": r[8],
    "qty_buy": float(r[9] or 0),       # مزدوج
    "qty_sell": float(r[10] or 0),     # مزدوج
    "category": r[11],
    "chemical": r[12],
    "code": r[13],
    "base_price": float(r[14] or 0)    # مزدوج
})


        conn.close()
        return jsonify(data)

    except Exception as e:
        print("🔥 خطأ السيرفر:", e)
        # return {"error": str(e)}, 500
        return jsonify({"error": str(e)}), 500

# ---------------------------------------------------------
@app.route("/save_invoice", methods=["POST"])
def save_invoice():
    try:

        data = request.json
        header = data["header"]
        items = data["items"]

        conn = get_conn()
        cur = conn.cursor()

        # 👑 1) حذف أي فاتورة بنفس الرقم مباشرة
        cur.execute(
            "DELETE FROM مبيعات WHERE [رقم الفاتورة] = ?",
            (header["invoiceNumber"],)
        )

        # 👑 2) إدخال المواد الجديدة
        for item in items:

            if not item["name"]:
                continue

            cur.execute("""
                INSERT INTO مبيعات
                (المادة, الكمية, [سعر المبيع], [حسم %], [رقم الطبخة],
                 المستخدم, من, إلى, التاريخ, الوقت, [رقم الفاتورة])
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                item["name"],
                item["quantity"],
                item["sellPrice"],
                item["discountPercent"],
                item["batchNo"],
                header["user"],
                header["from"],
                header["to"],
                header["date"],
                header["time"],
                header["invoiceNumber"]
            ))

        conn.commit()
        conn.close()

        # 🔥🔥 استدعاء تحديث جدول ك صيدلية بعد حفظ الفاتورة
        # run_query1()
        # يمكنك تشغيل التحديث في background حتى لا يبطئ الحفظ:
        import threading

        threading.Thread(target=run_query1).start()

        return jsonify({"status": "success"})

    except Exception as e:
        print("🔥 ERROR save_invoice:", e)
        return jsonify({"status":"error", "message": str(e)}), 500

# ---------------------------------------------------------
@app.route("/invoices_numbers")
def get_invoice_numbers():
    try:
        conn = get_conn()
        cur = conn.cursor()

        cur.execute("""
            SELECT [رقم الفاتورة]
            FROM مبيعات
            GROUP BY [رقم الفاتورة], التاريخ, الوقت
            ORDER BY التاريخ DESC, الوقت DESC
        """)

        rows = cur.fetchall()
        conn.close()

        # Access لا يحب tuples المعقدة
        numbers = [str(r[0]) for r in rows if r[0]]

        return jsonify(numbers)

    except Exception as e:
        print("🔥 خطأ invoices_numbers:", e)
        return jsonify([])   # 👈 مهم جداً

@app.route("/invoice")
def get_invoice():
    invoice_number = request.args.get("number")
    if not invoice_number:
        return jsonify({})

    conn = get_conn()
    cur = conn.cursor()

    # 🔹 جلب رأس الفاتورة (سطر واحد)
    cur.execute("""
        SELECT TOP 1
            المستخدم,
            من,
            إلى,
            التاريخ,
            الوقت,
            [رقم الفاتورة]
        FROM مبيعات
        WHERE [رقم الفاتورة] = ?
    """, (invoice_number,))
    header_row = cur.fetchone()

    if not header_row:
        conn.close()
        return jsonify({})

    # ✅ تحويل التاريخ والوقت
    invoice_date = header_row[3]
    invoice_time = header_row[4]

    formatted_date = ""
    formatted_time = ""

    # تنسيق التاريخ بصيغة 12/02/2026
    if invoice_date:
        formatted_date = invoice_date.strftime("%d/%m/%Y")

    # تنسيق الوقت بصيغة 04:08:21 PM
    # if invoice_time:
    #    formatted_time = invoice_time.strftime("%I:%M:%S %p")
    if invoice_time:
        hour_24 = invoice_time.hour
        suffix = "ص" if hour_24 < 12 else "م"
        formatted_time = invoice_time.strftime("%I:%M:%S") + f" {suffix}"

    header = {
        "user": header_row[0] or "",
        "from": header_row[1] or "",
        "to": header_row[2] or "",
        "date": formatted_date,
        "time": formatted_time,
        "invoiceNumber": header_row[5]
    }

    # 🔹 جلب مواد الفاتورة
    cur.execute("""
        SELECT
            المادة,
            الكمية,
            [سعر المبيع],
            [حسم %],
            [رقم الطبخة]
        FROM مبيعات
        WHERE [رقم الفاتورة] = ?
    """, (invoice_number,))

    rows = cur.fetchall()
    conn.close()

    items = []
    for r in rows:
        items.append({
            "name": r[0],
            "quantity": r[1],
            "sellPrice": r[2],
            "discountPercent": r[3],
            "batchNo": r[4]
        })

    return jsonify({
        "header": header,
        "items": items
    })

# ---------------------------------------------------------
# Endpoint لإرجاع جدول المبيعات لواجهة الجدول العائم
@app.route("/api/sales")
def api_sales():
    try:
        conn = get_conn()  # استخدام قاعدة بيانات المبيعات أو ك صيدلية حسب حاجتك
        cur = conn.cursor()

        # جلب بيانات المبيعات (يمكنك اختيار الحقول المطلوبة)
        cur.execute("""
    SELECT top 200
        المادة,
        الكمية,
        [سعر المبيع],
        [حسم %],
        [رقم الطبخة],
        [رقم الفاتورة],
        المستخدم,
        [من],
        [إلى],
        التاريخ,
        الوقت,
        تحديد,
        ترقيم
    FROM مبيعات
    ORDER BY التاريخ DESC, الوقت DESC
        """)
        rows = cur.fetchall()
        print("✔ عدد سجلات المبيعات:", len(rows))

        data = []
        for r in rows:
            data.append({
                "name": r[0],
                "quantity": r[1],
                "sellPrice": float(r[2] or 0),
                "discount": float(r[3] or 0),
                "batchNo": r[4],
                "invoiceNo": r[5],
                "user": r[6] or "",
                "from": r[7] or "",
                "to": r[8] or "",
                "date": r[9].strftime("%Y/%m/%d") if r[9] else "",
                "time": r[10].strftime("%H:%M:%S") if r[10] else "",
                "selected": r[11] or False,
                "index": r[12] or 0
            })

        conn.close()
        return jsonify(data)

    except Exception as e:
        print("🔥 خطأ api_sales:", e)
        return jsonify({"error": str(e)}), 500
# ---------------------------------------------------------
if __name__ == "__main__":

    # تحديث جدول ك صيدلية عند تشغيل السيرفر
    run_query1()

    app.run(port=8000, debug=True)


