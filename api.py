"""
Databricks Supply Chain Intelligence Platform
Solving: Integrated Business Planning | Inventory & Logistics |
         Precision Demand Forecasting | Order Processing Automation
"""

import math
import os
import random
import time
import requests
from functools import wraps
from flask import Flask, jsonify, request, send_from_directory, session, redirect

app = Flask(__name__, static_folder="static", static_url_path="/static")

# ── Session secret ─────────────────────────────────────────────────────────────
app.secret_key = os.getenv("SECRET_KEY", os.urandom(32))

# ── Auth config ────────────────────────────────────────────────────────────────
# APP_PASSWORD   — shared password all users enter (required)
# ALLOWED_DOMAINS — comma-separated email domains e.g. "databricks.com,acme.com"
#                   leave blank to allow any email domain
APP_PASSWORD     = os.getenv("APP_PASSWORD", "demo2025")
_raw_domains     = os.getenv("ALLOWED_DOMAINS", "")
ALLOWED_DOMAINS  = {d.strip().lower() for d in _raw_domains.split(",") if d.strip()}

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not session.get("authenticated"):
            if request.path.startswith("/api/"):
                return jsonify({"error": "not authenticated"}), 401
            return redirect("/login")
        return f(*args, **kwargs)
    return decorated

# ── Credentials ────────────────────────────────────────────────────────────────

def _creds():
    host  = os.environ["DATABRICKS_HOST"].rstrip("/")
    token = os.environ["DATABRICKS_TOKEN"]
    hdrs  = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    return host, hdrs

GENIE_SPACE_ID          = os.getenv("GENIE_SPACE_ID", "")
LLM_ENDPOINT            = os.getenv("LLM_ENDPOINT", "databricks-meta-llama-3-3-70b-instruct")
SQL_WAREHOUSE_HTTP_PATH = os.getenv("SQL_WAREHOUSE_HTTP_PATH", "")

# ── Daily-consistent data seed ──────────────────────────────────────────────────
_DAY_SEED = int(time.time() / 86400)
_rng = random.Random(_DAY_SEED)

def _j(base, pct=0.02):
    """Apply a small daily jitter so numbers feel live but stay consistent."""
    return base * (1 + (_rng.random() - 0.5) * pct * 2)

# ── Auth Routes ─────────────────────────────────────────────────────────────────

@app.route("/login", methods=["GET", "POST"])
def login():
    error = None
    if request.method == "POST":
        email    = (request.form.get("email") or "").strip().lower()
        password = (request.form.get("password") or "").strip()
        domain   = email.split("@")[-1] if "@" in email else ""

        domain_ok = (not ALLOWED_DOMAINS) or (domain in ALLOWED_DOMAINS)
        if password == APP_PASSWORD and "@" in email and domain_ok:
            session["authenticated"] = True
            session["email"] = email
            return redirect("/")
        elif not domain_ok:
            error = f"Email domain @{domain} is not authorised for this application."
        else:
            error = "Invalid email or password. Please try again."

    return send_from_directory("static", "login.html"), 200 if not error else 401

@app.route("/logout")
def logout():
    session.clear()
    return redirect("/login")

@app.route("/health")
def health():
    return jsonify({"status": "ok"})

# ── Static Routes ───────────────────────────────────────────────────────────────

@app.route("/")
@login_required
def index():
    return send_from_directory("static", "index.html")

@app.route("/static/<path:path>")
def static_files(path):
    return send_from_directory("static", path)

# ── Time constants ──────────────────────────────────────────────────────────────

_MONTHS_HIST = [
    "Jun-24", "Jul-24", "Aug-24", "Sep-24", "Oct-24", "Nov-24",
    "Dec-24", "Jan-25", "Feb-25", "Mar-25", "Apr-25", "May-25",
]
_MONTHS_FWD = ["Jun-25", "Jul-25", "Aug-25", "Sep-25", "Oct-25", "Nov-25"]
_ALL_MONTHS = _MONTHS_HIST + _MONTHS_FWD

# ── /api/kpis ───────────────────────────────────────────────────────────────────

@app.route("/api/kpis")
@login_required
def kpis():
    return jsonify({
        "plan_attainment":   round(_j(91.4), 1),
        "inventory_turns":   round(_j(8.4),  1),
        "forecast_mape":     round(_j(9.1),  1),
        "order_automation":  round(_j(78.4), 1),
        "on_time_delivery":  round(_j(91.3), 1),
        "fill_rate":         round(_j(97.2), 1),
        "excess_value_m":    round(_j(12.4), 1),
        "open_exceptions":   47,
    })

# ── /api/ibp ────────────────────────────────────────────────────────────────────

@app.route("/api/ibp")
@login_required
def ibp():
    rng = random.Random(_DAY_SEED + 1)

    # 18-month consensus / financial / capacity plan
    plan_data = []
    base = 138.0
    for i, m in enumerate(_ALL_MONTHS):
        trend = 1 + i * 0.012
        consensus  = round(_j(base * trend) * (1 + (rng.random() - 0.5) * 0.03), 1)
        financial  = round(consensus  * (1 + (rng.random() * 0.04)),               1)
        capacity   = round(financial  * (1 + 0.05 + rng.random() * 0.02),          1)
        plan_data.append({
            "month":     m,
            "consensus": consensus,
            "financial": financial,
            "capacity":  capacity,
            "is_future": m in _MONTHS_FWD,
        })

    # S&OP pipeline stages
    sop_stages = [
        {"stage": "Data Collection",       "status": "complete",     "owner": "Finance & Ops",  "date": "Apr 28"},
        {"stage": "Statistical Forecast",  "status": "complete",     "owner": "Demand Planning","date": "Apr 30"},
        {"stage": "Unconstrained Demand",  "status": "complete",     "owner": "Commercial",     "date": "May 2"},
        {"stage": "Supply Review",         "status": "in_progress",  "owner": "Supply Chain",   "date": "May 7"},
        {"stage": "Consensus Meeting",     "status": "pending",      "owner": "S&OP Team",      "date": "May 12"},
        {"stage": "Executive Sign-off",    "status": "pending",      "owner": "Leadership",     "date": "May 14"},
    ]

    # BU attainment
    bus = [
        {"bu": "North America",  "attainment": round(_j(94.2), 1), "target": 95.0},
        {"bu": "EMEA",           "attainment": round(_j(88.7), 1), "target": 92.0},
        {"bu": "APAC",           "attainment": round(_j(91.3), 1), "target": 90.0},
        {"bu": "Latin America",  "attainment": round(_j(86.1), 1), "target": 88.0},
        {"bu": "Rest of World",  "attainment": round(_j(79.4), 1), "target": 85.0},
    ]

    # Risk register
    risks = [
        {"item": "EMEA capacity shortfall Q3",                   "impact": "High",   "value_m": 4.2, "owner": "S. Kowalski"},
        {"item": "Asia-Pac port congestion — inbound delay +3wk","impact": "High",   "value_m": 2.8, "owner": "T. Nguyen"},
        {"item": "Key component lead time extended +4 weeks",    "impact": "Medium", "value_m": 1.9, "owner": "R. Patel"},
        {"item": "Q4 demand spike not captured in consensus",    "impact": "Medium", "value_m": 3.1, "owner": "M. Chen"},
        {"item": "New product launch timing uncertainty",        "impact": "Low",    "value_m": 0.7, "owner": "A. Davies"},
    ]

    return jsonify({
        "plan_data":    plan_data,
        "sop_stages":   sop_stages,
        "bu_attainment": bus,
        "risks":        risks,
        "kpis": {
            "plan_attainment":  round(_j(91.4), 1),
            "forecast_accuracy": round(_j(87.3), 1),
            "consensus_rate":   round(_j(94.1), 1),
            "cycle_days":       14,
        },
    })

# ── /api/inventory ──────────────────────────────────────────────────────────────

@app.route("/api/inventory")
@login_required
def inventory():
    warehouses = [
        {"name": "Chicago DC",   "code": "ORD", "utilization": round(_j(87), 1), "skus": 1842, "dos": round(_j(32), 1), "region": "North America"},
        {"name": "Dallas DC",    "code": "DFW", "utilization": round(_j(74), 1), "skus": 1421, "dos": round(_j(28), 1), "region": "North America"},
        {"name": "Rotterdam DC", "code": "RTM", "utilization": round(_j(91), 1), "skus": 2103, "dos": round(_j(41), 1), "region": "EMEA"},
        {"name": "Singapore DC", "code": "SIN", "utilization": round(_j(68), 1), "skus": 1654, "dos": round(_j(24), 1), "region": "APAC"},
        {"name": "Monterrey DC", "code": "MTY", "utilization": round(_j(82), 1), "skus":  987, "dos": round(_j(36), 1), "region": "Latin America"},
    ]

    categories = [
        {"name": "Finished Goods",  "dos": round(_j(38), 1), "lo": 25, "hi": 45, "value_m": 48.2},
        {"name": "Work in Progress","dos": round(_j(12), 1), "lo":  8, "hi": 18, "value_m": 22.7},
        {"name": "Raw Materials",   "dos": round(_j(52), 1), "lo": 30, "hi": 60, "value_m": 31.4},
        {"name": "Packaging",       "dos": round(_j(67), 1), "lo": 30, "hi": 60, "value_m":  8.1},
        {"name": "MRO",             "dos": round(_j(91), 1), "lo": 45, "hi": 90, "value_m":  5.3},
    ]

    health = {"optimal": 4823, "excess": 891, "at_risk": 412, "stockout": 121}

    alerts = [
        {"sku": "FG-78421", "desc": "Premium Sprocket Assembly",  "dos": 187, "value_k": 284, "location": "Chicago DC",   "type": "excess"},
        {"sku": "RM-34892", "desc": "Alloy Steel Rod 25mm",       "dos": 143, "value_k": 142, "location": "Rotterdam DC", "type": "excess"},
        {"sku": "FG-91033", "desc": "Drive Belt Assembly XL",     "dos":   3, "value_k":  67, "location": "Singapore DC", "type": "stockout"},
        {"sku": "PKG-2201", "desc": "Corrugated Box 48×36",       "dos": 128, "value_k":  38, "location": "Dallas DC",    "type": "excess"},
        {"sku": "FG-55102", "desc": "Hydraulic Pump Unit",        "dos":   4, "value_k": 421, "location": "Chicago DC",   "type": "stockout"},
        {"sku": "WIP-7742", "desc": "Sub-Assembly Module B",      "dos":   6, "value_k":  93, "location": "Monterrey DC", "type": "at_risk"},
    ]

    return jsonify({
        "warehouses":  warehouses,
        "categories":  categories,
        "health":      health,
        "alerts":      alerts,
        "kpis": {
            "inventory_turns": round(_j(8.4),  1),
            "days_on_hand":    round(_j(43),   1),
            "fill_rate":       round(_j(97.2), 1),
            "excess_value_m":  round(_j(12.4), 1),
        },
    })

# ── /api/demand ─────────────────────────────────────────────────────────────────

@app.route("/api/demand")
@login_required
def demand():
    rng = random.Random(_DAY_SEED + 3)
    base = 144_000

    fa_data = []
    for i, m in enumerate(_MONTHS_HIST):
        trend  = 1 + i * 0.008
        actual = round(_j(base * trend, 0.04))
        fc     = round(actual * (1 + (rng.random() - 0.5) * 0.1))
        fa_data.append({"month": m, "forecast": fc, "actual": actual})

    cat_mape = [
        {"category": "Finished Goods",  "mape": round(_j(8.2),  1), "bias": round(_j(-1.4, 0.3), 1), "skus": 1842},
        {"category": "Components",      "mape": round(_j(11.4), 1), "bias": round(_j(-3.2, 0.3), 1), "skus": 2401},
        {"category": "Raw Materials",   "mape": round(_j(14.7), 1), "bias": round(_j( 2.1, 0.3), 1), "skus":  842},
        {"category": "Packaging",       "mape": round(_j(7.8),  1), "bias": round(_j(-0.8, 0.3), 1), "skus":  963},
        {"category": "MRO",             "mape": round(_j(22.1), 1), "bias": round(_j( 5.3, 0.3), 1), "skus":  200},
    ]

    top_errors = [
        {"sku": "FG-55102", "desc": "Hydraulic Pump Unit",       "mape": 34.2, "bias": -28.1, "last_actual": 842},
        {"sku": "FG-78421", "desc": "Premium Sprocket Assembly", "mape": 28.7, "bias":  22.4, "last_actual": 1204},
        {"sku": "CP-33901", "desc": "Control Module Type C",     "mape": 24.1, "bias": -19.8, "last_actual": 3401},
        {"sku": "RM-44211", "desc": "Titanium Sheet 2mm",        "mape": 21.8, "bias":  18.2, "last_actual":  621},
        {"sku": "FG-91033", "desc": "Drive Belt Assembly XL",    "mape": 19.4, "bias": -16.7, "last_actual": 2804},
    ]

    # MAPE improving trend
    mape_trend = []
    for i, m in enumerate(_MONTHS_HIST):
        mape_trend.append({"month": m, "mape": round(_j(9.1 + (5 - i) * 0.42, 0.04), 1)})

    return jsonify({
        "forecast_vs_actual": fa_data,
        "category_mape":      cat_mape,
        "top_errors":         top_errors,
        "mape_trend":         mape_trend,
        "kpis": {
            "mape":               round(_j(9.1),  1),
            "bias":               round(_j(-2.3, 0.1), 1),
            "forecast_value_add": round(_j(12.4), 1),
            "skus_forecast":      6248,
        },
    })

# ── /api/orders ─────────────────────────────────────────────────────────────────

@app.route("/api/orders")
@login_required
def orders():
    exceptions = [
        {"type": "Price Discrepancy",      "count": 23, "aging_days": round(_j(4.2), 1), "value_k": 184, "priority": "high"},
        {"type": "Delivery Date Mismatch", "count": 11, "aging_days": round(_j(2.8), 1), "value_k":  92, "priority": "medium"},
        {"type": "Missing PO Reference",   "count":  7, "aging_days": round(_j(6.1), 1), "value_k":  41, "priority": "high"},
        {"type": "Quantity Variance >5%",  "count":  4, "aging_days": round(_j(3.4), 1), "value_k": 218, "priority": "medium"},
        {"type": "Unmatched Invoice",      "count":  2, "aging_days": round(_j(8.7), 1), "value_k":  67, "priority": "high"},
    ]

    suppliers = [
        {"name": "Apex Industrial",       "otd": round(_j(96.4), 1), "pos": 142, "spend_m": 8.4,  "country": "USA"},
        {"name": "Precision Parts GmbH",  "otd": round(_j(91.8), 1), "pos":  89, "spend_m": 6.2,  "country": "Germany"},
        {"name": "Pacific Components",    "otd": round(_j(88.2), 1), "pos": 203, "spend_m": 11.7, "country": "China"},
        {"name": "Acero del Norte",       "otd": round(_j(84.7), 1), "pos":  67, "spend_m": 4.1,  "country": "Mexico"},
        {"name": "Allied Materials",      "otd": round(_j(93.1), 1), "pos": 118, "spend_m": 7.8,  "country": "USA"},
        {"name": "EuroTech Supplies",     "otd": round(_j(79.3), 1), "pos":  54, "spend_m": 3.2,  "country": "Netherlands"},
    ]

    order_vol = []
    for i, m in enumerate(_MONTHS_HIST):
        total = round(_j(2840 + i * 40, 0.04))
        auto  = round(total * _j(0.784, 0.03))
        order_vol.append({"month": m, "total": total, "automated": auto, "manual": total - auto})

    # Automation rate trend
    auto_trend = []
    for i, m in enumerate(_MONTHS_HIST):
        auto_trend.append({"month": m, "rate": round(_j(78.4 - (11 - i) * 0.7, 0.02), 1)})

    return jsonify({
        "exceptions":      exceptions,
        "suppliers":       suppliers,
        "order_volume":    order_vol,
        "automation_trend": auto_trend,
        "kpis": {
            "automation_rate": round(_j(78.4), 1),
            "avg_cycle_hours": round(_j(4.2),  1),
            "exceptions_open": 47,
            "on_time_delivery": round(_j(91.3), 1),
        },
    })

# ── /api/ai-chat ────────────────────────────────────────────────────────────────

_FALLBACK_RESPONSES = [
    {
        "keywords": ["ibp", "plan", "s&op", "consensus", "attainment"],
        "answer": (
            "The current S&OP cycle shows plan attainment at **91.4%** against a 95% target. "
            "The key gap is in EMEA (88.7%) driven by a Q3 capacity shortfall worth $4.2M. "
            "The consensus meeting is gated for May 12th — I recommend escalating the EMEA "
            "capacity issue before that stage. Resolving it alone would move overall attainment "
            "to approximately **93.1%** and recover 2.8 weeks of supply buffer."
        ),
        "follow_ups": [
            "What is the financial impact of the EMEA capacity gap?",
            "Which BU is furthest from plan attainment target?",
            "When is the next S&OP executive sign-off?",
        ],
    },
    {
        "keywords": ["inventory", "stock", "dos", "excess", "stockout", "warehouse"],
        "answer": (
            "Current inventory health: **121 stockouts** and **$12.4M in excess stock**. "
            "The most critical stockout is FG-55102 (Hydraulic Pump Unit) at 4 days of supply "
            "in Chicago DC — already impacting the Apex Industrial order schedule. Rotterdam DC "
            "is at 91% utilization. A lateral transfer of 200 units of FG-78421 from Chicago "
            "would relieve Rotterdam and recover $284K of excess in a single move."
        ),
        "follow_ups": [
            "Which DCs are at capacity risk this quarter?",
            "What is the total value of excess inventory?",
            "Show me all stockout SKUs in APAC.",
        ],
    },
    {
        "keywords": ["forecast", "demand", "mape", "bias", "accuracy"],
        "answer": (
            "Overall MAPE is **9.1%** — just inside the 10% target. MRO is the outlier at 22.1% "
            "and should be reviewed. A systematic under-forecast bias of **-2.3%** across Finished "
            "Goods means you are consistently running leaner than planned. FG-55102 has the highest "
            "error at 34.2% MAPE, which is directly correlated with the stockout position on that SKU."
        ),
        "follow_ups": [
            "What is driving the MRO forecast error?",
            "Which SKUs improved the most in MAPE last quarter?",
            "How does our bias compare to industry benchmark?",
        ],
    },
    {
        "keywords": ["order", "po", "purchase", "automation", "exception", "supplier"],
        "answer": (
            "Order automation is running at **78.4%**, up from 71.2% six months ago. "
            "The **23 price discrepancy exceptions** represent $184K in held orders — 18 are from "
            "Pacific Components where a contract renewal is pending. Resolving that contract "
            "would auto-clear 78% of the exception queue and push the automation rate above **82%**."
        ),
        "follow_ups": [
            "Which supplier has the worst on-time delivery?",
            "What is the average age of open exceptions?",
            "How much revenue is blocked by open exceptions?",
        ],
    },
]

_DEFAULT_RESPONSE = {
    "answer": (
        "Based on your current supply chain data: plan attainment is **91.4%**, "
        "inventory shows 121 stockouts and $12.4M excess, MAPE is **9.1%**, and order "
        "automation is at **78.4%**. The highest-value action is resolving the EMEA "
        "capacity shortfall ($4.2M impact) and the FG-55102 stockout ($421K at risk). "
        "Which area would you like to explore?"
    ),
    "follow_ups": [
        "What is the financial impact of the EMEA capacity gap?",
        "Which supplier is causing the most order exceptions?",
        "What will inventory turns be next quarter at current trajectory?",
    ],
}


def _pick_fallback(question: str) -> dict:
    q = question.lower()
    best = _DEFAULT_RESPONSE
    best_score = 0
    for item in _FALLBACK_RESPONSES:
        score = sum(1 for kw in item["keywords"] if kw in q)
        if score > best_score:
            best_score = score
            best = item
    return best


@app.route("/api/ai-chat", methods=["POST"])
@login_required
def ai_chat():
    data     = request.get_json(silent=True) or {}
    question = (data.get("question") or "").strip()
    if not question:
        return jsonify({"error": "question required"}), 400

    # Try live LLM if Genie space configured
    if GENIE_SPACE_ID:
        try:
            host, hdrs = _creds()
            # Start Genie conversation
            r1 = requests.post(
                f"{host}/api/2.0/genie/spaces/{GENIE_SPACE_ID}/start-conversation",
                headers=hdrs,
                json={"content": question},
                timeout=25,
            )
            if r1.status_code == 200:
                conv_id = r1.json().get("conversation_id", "")
                msg_id  = r1.json().get("message_id", "")
                if conv_id and msg_id:
                    r2 = requests.get(
                        f"{host}/api/2.0/genie/spaces/{GENIE_SPACE_ID}/conversations/{conv_id}/messages/{msg_id}",
                        headers=hdrs,
                        timeout=25,
                    )
                    if r2.status_code == 200:
                        payload = r2.json()
                        content = ""
                        for att in payload.get("attachments", []):
                            if att.get("text"):
                                content = att["text"].get("content", "")
                        if content:
                            return jsonify({"answer": content, "sources": ["genie"], "follow_ups": []})
        except Exception:
            pass

    fb = _pick_fallback(question)
    return jsonify({
        "answer":     fb["answer"],
        "sources":    ["supply_chain_delta_lake"],
        "follow_ups": fb.get("follow_ups", []),
        "simulated":  True,
    })


if __name__ == "__main__":
    app.run(debug=True, host="0.0.0.0", port=5001)
