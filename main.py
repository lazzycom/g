import os
import hmac
import json
import time
import hashlib
import sqlite3
import secrets
import threading
from pathlib import Path
from contextlib import asynccontextmanager
from urllib.parse import parse_qsl

from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from aiogram import Bot, Dispatcher
from aiogram.filters import CommandStart
from aiogram.types import InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo, Update, Message

BASE = Path(__file__).parent
BOT_TOKEN = os.environ.get("BOT_TOKEN", "")
WEBAPP_URL = os.environ.get("WEBAPP_URL", "").rstrip("/")
DEV = os.environ.get("DEV") == "1"
DB_PATH = os.environ.get("DB_PATH", str(BASE / "data.db"))
WEBHOOK_SECRET = hashlib.sha256(("wh" + BOT_TOKEN).encode()).hexdigest()[:32]
START_BALANCE = 50000  # центы: $500.00
FREE_COOLDOWN = 24 * 3600
rng = secrets.SystemRandom()

# ---------- Каталог призов (value в центах) ----------
PRIZES = {
    "none":     dict(name="Ничего", emoji="😔", kind="none", value=0, rarity="none"),
    "deff":     dict(name="Дефф от Чапаева", emoji="⭐", kind="item", value=7500, rarity="legendary"),
    "deff_p":   dict(name="Дефф от Чапаева", emoji="⭐", kind="item", value=35000, rarity="legendary"),
    "deff_vip": dict(name="Дефф от Чапаева", emoji="⭐", kind="item", value=90000, rarity="legendary"),
    "c5":    dict(name="$5", emoji="💵", kind="cash", value=500, rarity="common"),
    "c15":   dict(name="$15", emoji="💵", kind="cash", value=1500, rarity="common"),
    "c25":   dict(name="$25", emoji="💵", kind="cash", value=2500, rarity="common"),
    "c30":   dict(name="$30", emoji="💵", kind="cash", value=3000, rarity="common"),
    "c60":   dict(name="$60", emoji="💰", kind="cash", value=6000, rarity="epic"),
    "c70":   dict(name="$70", emoji="💵", kind="cash", value=7000, rarity="rare"),
    "c80":   dict(name="$80", emoji="💵", kind="cash", value=8000, rarity="common"),
    "c200":  dict(name="$200", emoji="💰", kind="cash", value=20000, rarity="rare"),
    "c220":  dict(name="$220", emoji="💰", kind="cash", value=22000, rarity="epic"),
    "c500":  dict(name="$500", emoji="🤑", kind="cash", value=50000, rarity="epic"),
    "c600":  dict(name="$600", emoji="🤑", kind="cash", value=60000, rarity="epic"),
    "st_s":  dict(name="Серебряный статус", emoji="🥈", kind="item", value=3500, rarity="rare"),
    "st_g":  dict(name="Золотой статус", emoji="🥇", kind="item", value=12000, rarity="epic"),
    "st_p":  dict(name="Платиновый статус", emoji="💎", kind="item", value=32000, rarity="epic"),
    "bonus": dict(name="Бонус x2", emoji="🎁", kind="item", value=2000, rarity="rare"),
    "dice":  dict(name="Кубик удачи", emoji="🎲", kind="item", value=1500, rarity="common"),
    "pawn":  dict(name="Синяя пешка", emoji="♟", kind="item", value=4000, rarity="rare"),
    "chips": dict(name="Стопка фишек", emoji="🪙", kind="item", value=8000, rarity="rare"),
    "crown": dict(name="Корона Chapaevv", emoji="👑", kind="item", value=18000, rarity="epic"),
    "deff_c": dict(name="Дефф от Чапаева", emoji="⭐", kind="item", value=40000, rarity="legendary"),
    "c150":  dict(name="$150", emoji="💵", kind="cash", value=15000, rarity="common"),
    "c350":  dict(name="$350", emoji="💰", kind="cash", value=35000, rarity="rare"),
    "c800":  dict(name="$800", emoji="🤑", kind="cash", value=80000, rarity="epic"),
    "st_m":  dict(name="Мифический статус", emoji="🔥", kind="item", value=70000, rarity="epic"),
    "deff_m": dict(name="Дефф от Чапаева", emoji="⭐", kind="item", value=180000, rarity="legendary"),
}

CASES = {
    "free": dict(name="Бесплатный кейс", price=0, emoji="🎁",
                 drops=[("deff", 30), ("none", 70)]),
    "starter": dict(name="Starter", price=2500, emoji="📦",
                    drops=[("c5", 40), ("c15", 30), ("st_s", 20), ("c60", 8), ("deff", 2)]),
    "chapaevv": dict(name="Chapaevv", price=7500, emoji="🎲",
                     drops=[("dice", 40), ("pawn", 28), ("chips", 18), ("crown", 10), ("deff_c", 4)]),
    "gold": dict(name="Gold", price=10000, emoji="🧰",
                 drops=[("c25", 42), ("c70", 28), ("st_g", 18), ("c220", 8), ("deff_p", 4)]),
    "royal": dict(name="Royal", price=25000, emoji="👑",
                  drops=[("c80", 40), ("c200", 28), ("st_p", 17), ("c500", 9), ("deff_vip", 6)]),
    "mythic": dict(name="Mythic", price=50000, emoji="🔥",
                   drops=[("c150", 40), ("c350", 30), ("st_m", 16), ("c800", 10), ("deff_m", 4)]),
}


def pub_prize(key):
    p = dict(PRIZES[key])
    p["key"] = key
    return p


def roll(case_id):
    drops = CASES[case_id]["drops"]
    total = sum(w for _, w in drops)
    r = rng.randrange(total)
    acc = 0
    for key, w in drops:
        acc += w
        if r < acc:
            return key
    return drops[-1][0]


# ---------- БД ----------
db = sqlite3.connect(DB_PATH, check_same_thread=False)
db.row_factory = sqlite3.Row
lock = threading.Lock()
db.executescript("""
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY, name TEXT, username TEXT,
  balance INTEGER NOT NULL, free_at INTEGER NOT NULL DEFAULT 0, spins INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS inv(
  id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER NOT NULL, key TEXT NOT NULL, created INTEGER NOT NULL);
""")
db.commit()


def verify_init_data(init_data: str):
    if not init_data:
        if DEV:
            return {"id": 1, "first_name": "Dev", "username": "dev"}
        raise HTTPException(401, "Откройте приложение через Telegram")
    pairs = dict(parse_qsl(init_data, keep_blank_values=True))
    got = pairs.pop("hash", "")
    check = "\n".join(f"{k}={v}" for k, v in sorted(pairs.items()))
    secret = hmac.new(b"WebAppData", BOT_TOKEN.encode(), hashlib.sha256).digest()
    calc = hmac.new(secret, check.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(calc, got):
        raise HTTPException(401, "Неверная подпись")
    if time.time() - int(pairs.get("auth_date", "0")) > 86400 * 2:
        raise HTTPException(401, "Сессия устарела, перезапустите приложение")
    return json.loads(pairs["user"])


def get_user(request: Request):
    u = verify_init_data(request.headers.get("X-Init-Data", ""))
    name = (u.get("first_name", "") + " " + u.get("last_name", "")).strip() or "Игрок"
    row = db.execute("SELECT * FROM users WHERE id=?", (u["id"],)).fetchone()
    if not row:
        db.execute("INSERT INTO users(id,name,username,balance) VALUES(?,?,?,?)",
                   (u["id"], name, u.get("username", ""), START_BALANCE))
        db.commit()
        row = db.execute("SELECT * FROM users WHERE id=?", (u["id"],)).fetchone()
    return row


def free_in(row):
    return max(0, row["free_at"] + FREE_COOLDOWN - int(time.time()))


def snapshot(uid):
    row = db.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    return {"balance": row["balance"], "free_in": free_in(row), "spins": row["spins"]}


# ---------- Бот ----------
bot = Bot(BOT_TOKEN) if BOT_TOKEN else None
dp = Dispatcher()


@dp.message(CommandStart())
async def on_start(message: Message):
    kb = InlineKeyboardMarkup(inline_keyboard=[[
        InlineKeyboardButton(text="🎰 Открыть Chapaevv", web_app=WebAppInfo(url=WEBAPP_URL))
    ]])
    await message.answer("Добро пожаловать в <b>Chapaevv</b>!\nСтартовый баланс $500 и бесплатный кейс уже ждут.",
                         reply_markup=kb, parse_mode="HTML")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if bot and WEBAPP_URL:
        await bot.set_webhook(f"{WEBAPP_URL}/webhook/{WEBHOOK_SECRET}",
                              secret_token=WEBHOOK_SECRET, drop_pending_updates=True)
    yield
    if bot:
        await bot.session.close()


app = FastAPI(lifespan=lifespan)
@app.middleware("http")
async def no_cache(request: Request, call_next):
    resp = await call_next(request)
    if request.url.path == "/" or request.url.path.startswith("/static"):
        resp.headers["Cache-Control"] = "no-cache, must-revalidate"
    return resp


app.mount("/static", StaticFiles(directory=BASE / "static"), name="static")


@app.get("/", response_class=HTMLResponse)
def index():
    return (BASE / "templates" / "index.html").read_text(encoding="utf-8")


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/webhook/{secret}")
async def webhook(secret: str, request: Request):
    if secret != WEBHOOK_SECRET or request.headers.get("X-Telegram-Bot-Api-Secret-Token") != WEBHOOK_SECRET:
        raise HTTPException(403)
    update = Update.model_validate(await request.json(), context={"bot": bot})
    await dp.feed_update(bot, update)
    return JSONResponse({"ok": True})


# ---------- API ----------
@app.post("/api/me")
def api_me(request: Request):
    with lock:
        u = get_user(request)
        cases = []
        for cid, c in CASES.items():
            total = sum(w for _, w in c["drops"])
            cases.append({"id": cid, "name": c["name"], "price": c["price"], "emoji": c["emoji"],
                          "prizes": [dict(pub_prize(k), chance=round(w * 100 / total, 1)) for k, w in c["drops"]]})
        return {"id": u["id"], "name": u["name"], "cases": cases, **snapshot(u["id"])}


@app.post("/api/open")
async def api_open(request: Request):
    body = await request.json()
    cid = body.get("case_id")
    if cid not in CASES:
        raise HTTPException(400, "Кейс не найден")
    with lock:
        u = get_user(request)
        c = CASES[cid]
        now = int(time.time())
        if cid == "free":
            if free_in(u) > 0:
                raise HTTPException(400, "Бесплатный кейс уже использован")
            db.execute("UPDATE users SET free_at=? WHERE id=?", (now, u["id"]))
        else:
            if u["balance"] < c["price"]:
                raise HTTPException(400, "Недостаточно средств. Пополните баланс")
            db.execute("UPDATE users SET balance=balance-? WHERE id=?", (c["price"], u["id"]))
        key = roll(cid)
        p = PRIZES[key]
        inv_id = None
        if p["kind"] == "cash":
            db.execute("UPDATE users SET balance=balance+? WHERE id=?", (p["value"], u["id"]))
        elif p["kind"] == "item":
            cur = db.execute("INSERT INTO inv(uid,key,created) VALUES(?,?,?)", (u["id"], key, now))
            inv_id = cur.lastrowid
        db.execute("UPDATE users SET spins=spins+1 WHERE id=?", (u["id"],))
        db.commit()
        return {"prize": pub_prize(key), "inv_id": inv_id, **snapshot(u["id"])}


@app.post("/api/inventory")
def api_inventory(request: Request):
    with lock:
        u = get_user(request)
        rows = db.execute("SELECT * FROM inv WHERE uid=? ORDER BY id DESC", (u["id"],)).fetchall()
        return {"items": [dict(pub_prize(r["key"]), inv_id=r["id"], created=r["created"]) for r in rows]}


@app.post("/api/sell")
async def api_sell(request: Request):
    body = await request.json()
    with lock:
        u = get_user(request)
        row = db.execute("SELECT * FROM inv WHERE id=? AND uid=?", (int(body.get("inv_id", 0)), u["id"])).fetchone()
        if not row:
            raise HTTPException(404, "Предмет не найден")
        db.execute("DELETE FROM inv WHERE id=?", (row["id"],))
        db.execute("UPDATE users SET balance=balance+? WHERE id=?", (PRIZES[row["key"]]["value"], u["id"]))
        db.commit()
        return snapshot(u["id"])


@app.post("/api/topup")
async def api_topup(request: Request):
    body = await request.json()
    method = body.get("method")
    try:
        cents = int(round(float(body.get("amount", 0)) * 100))
    except (TypeError, ValueError):
        raise HTTPException(400, "Неверная сумма")
    if method not in ("crypto", "card", "stars"):
        raise HTTPException(400, "Неверный метод")
    if not 100 <= cents <= 1000000:
        raise HTTPException(400, "Сумма от $1 до $10 000")
    with lock:
        u = get_user(request)
        db.execute("UPDATE users SET balance=balance+? WHERE id=?", (cents, u["id"]))  # демо-имитация оплаты
        db.commit()
        return snapshot(u["id"])
