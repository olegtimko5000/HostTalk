from flask import Flask,render_template,request,jsonify,send_from_directory,session,abort
from flask_socketio import SocketIO,emit,join_room,leave_room
from werkzeug.utils import secure_filename
from werkzeug.security import generate_password_hash, check_password_hash
import webbrowser
import socket
import ssl
import subprocess
import threading
import platform
import os
import sys
import shutil
import time
import uuid
import secrets
import hmac

CERT_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cert.pem")
KEY_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "key.pem")

# ---------------------------------------------------------------------------
# Colored console logging
#   green  -> server itself: startup, shutdown, connect/disconnect
#   red    -> site activity: chats (join/leave/message) and calls
#   purple -> file activity: uploads / files sent in chat
#   orange -> critical errors (something actually failed / degraded)
#   yellow -> non-critical warnings (rejected attempts, missing optional info)
#   blue   -> highlighted inline within another color: a chat's name/password
# ---------------------------------------------------------------------------
_GREEN = "\033[92m"
_RED = "\033[91m"
_PURPLE = "\033[95m"
_ORANGE = "\033[38;5;208m"
_YELLOW = "\033[93m"
_BLUE = "\033[94m"
_CYAN = "\033[96m"
_RESET = "\033[0m"

def log_server(msg):
    print(f"{_GREEN}{msg}{_RESET}")

def log_activity(msg):
    print(f"{_RED}{msg}{_RESET}")

def log_file(msg):
    print(f"{_PURPLE}{msg}{_RESET}")

def log_error(msg):
    print(f"{_ORANGE}{msg}{_RESET}")

def log_warning(msg):
    print(f"{_YELLOW}{msg}{_RESET}")

def hl(text, base_color):
    """Highlight a chat name/password in blue within a line of another color."""
    return f"{_BLUE}{text}{_RESET}{base_color}"

def ip_tag(ip, base_color):
    """Highlight a user's IP address in turquoise/cyan within a line of another color."""
    return f"{_CYAN}[{ip}]{_RESET}{base_color}"


def ensure_self_signed_cert():
    """Generate a self-signed HTTPS certificate once, reuse it on later runs.

    eventlet (which Flask-SocketIO uses under the hood) needs real cert/key
    files -- it doesn't understand Werkzeug's ssl_context='adhoc' shortcut.
    """
    if os.path.exists(CERT_PATH) and os.path.exists(KEY_PATH):
        return CERT_PATH, KEY_PATH

    import datetime
    from cryptography import x509
    from cryptography.x509.oid import NameOID
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "HostTalk")])
    now = datetime.datetime.now(datetime.timezone.utc)

    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=3650))
        .add_extension(
            x509.SubjectAlternativeName([x509.DNSName("localhost")]),
            critical=False,
        )
        .sign(key, hashes.SHA256())
    )

    with open(CERT_PATH, "wb") as f:
        f.write(cert.public_bytes(serialization.Encoding.PEM))
    with open(KEY_PATH, "wb") as f:
        f.write(key.private_bytes(
            encoding=serialization.Encoding.PEM,
            format=serialization.PrivateFormat.TraditionalOpenSSL,
            encryption_algorithm=serialization.NoEncryption(),
        ))

    log_server(f"│ Generated self-signed certificate: {CERT_PATH}")
    return CERT_PATH, KEY_PATH

if(platform.system()=="Windows"):
    import pystray
    from PIL import Image
    from pystray import MenuItem as dihtem
    import ctypes

HOSTTALK0INFO0VER=1.0

APPDATAAHH=os.getenv("APPDATA")
if APPDATAAHH:
    APPROOT=os.path.join(APPDATAAHH,"HostTalk")
else:
    APPROOT=os.path.join(os.path.expanduser("~"),".hosttalk")
os.makedirs(APPROOT,exist_ok=True)

def exe():
    if getattr(sys,'frozen',False):
        return sys._MEIPASS
    return os.path.dirname(os.path.abspath(__file__))

temp0dih0server=exe()

def packurbagsahh(dih,seconddih):
    # Wipe the destination first so files removed/renamed in the source
    # (old icon versions etc.) can never linger and get served by mistake.
    if os.path.exists(seconddih):
        shutil.rmtree(seconddih)
    os.makedirs(seconddih,exist_ok=True)
    for dihh in os.listdir(dih):
        sdih=os.path.join(dih,dihh)
        ddih=os.path.join(seconddih,dihh)
        if os.path.isdir(sdih):
            shutil.copytree(sdih,ddih,dirs_exist_ok=True)
        else:
            shutil.copy2(sdih,ddih)

packurbagsahh(os.path.join(temp0dih0server,"static"),
              os.path.join(APPROOT,"static"))
packurbagsahh(os.path.join(temp0dih0server,"templates"),
              os.path.join(APPROOT,"templates"))

log_server(f"│ Server files source : {temp0dih0server}")
log_server(f"│ Served from (live)  : {APPROOT}")
_attach_check = os.path.join(APPROOT, "static", "icons")
if os.path.isdir(_attach_check):
    log_server(f"│ Icons currently served: {', '.join(sorted(os.listdir(_attach_check)))}")

if(platform.system()=="Windows"):
    ker=ctypes.WinDLL("kernel32")
    use=ctypes.WinDLL("user32")
    SH=5
    HI=0

    def consolepi():
        return ker.GetConsoleWindow()

    def hideall():
        h=consolepi()
        if(h):
            use.ShowWindow(h,HI)

    def showall():
        h=consolepi()
        if h:
            use.ShowWindow(h,SH)

    def traySH(ic,it):
        if platform.system() == "Windows":
            h=consolepi()
            if h:
                use.ShowWindow(h,SH)

    def trayQU(ic,it):
        try:
            s.stop()
        except:
            pass
        ic.stop()
        os._exit(0)

    def trayIC():
        if platform.system() != "Windows":
            return
        icon_path=os.path.join(exe(),'icon.ico')
        if os.path.exists(icon_path):
            img=Image.open(icon_path)
        else:
            log_warning(f"│ Missing tray icon at {icon_path}, using fallback icon")
            img=Image.new("RGB",(64,64),"#3a6ff7")
        menu=(
            dihtem("show console",traySH),
            dihtem("quit",trayQU)
        )
        icon=pystray.Icon("HostTalk",img,"HostTalk Server",menu)
        icon.run()
else:
    def consolepi():
        return None

ss='Error'
se='Error'
pref0admintoall=False
pref0showall=True
startcommandline=False #remember ur ahh to turn ts to false in production

if startcommandline:
    temp0in0com=input("Press Enter to start server or enter -s to enter command mode... ")
    if temp0in0com.strip()=="":
        pass
    elif temp0in0com.strip()=="-s":
        print('Commands activated.')
        print('Enter "settings" to change settings')
        temp0in0call=input()
        if(temp0in0call.lower().strip()=="settings"):
            print("SETTINGS :\n 1 => Admin permission to any user(bool)\n 2 => Show sensitive information in the server console(bool)")
            temp0in0set=input().lower().strip()
            if temp0in0set=="1":
                val=input("Enable admin permission to any user? (y/n): ").lower().strip()
                pref0admintoall = val in ("y","yes","1","true")
            elif temp0in0set=="2":
                val=input("Show sensitive info in console? (y/n): ").lower().strip()
                pref0showall = val in ("y","yes","1","true")
        else:
            print('Unknown command. Starting server')
            pass

def cityboii():
    se=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
    try:
        se.connect(('8.8.8.8',80))
        f=se.getsockname()[0]
    except Exception:
        f='127.0.0.1'
    finally:
        se.close()
    try:
        if(platform.system()=='Windows'):
            ss=subprocess.check_output(['powershell',"-Command","(Get-NetConnectionProfile | Where-object {$_.InterfaceAlias -like '*Wi-Fi*'}).Name"],
                                        text=True).strip()
        elif(platform.system()=="Linux"):
            ss=subprocess.check_output(['iwgetid',"-r"],text=True).strip()
        elif(platform.system()=='Darwin'):
            ss=subprocess.check_output(['/System/Library/PrivateFrameworks/Apple80211.framework/Version/Current/Resources/airport',"-I"],text=True).split(
                'SSID: ')[1].splitlines()[0]
    except Exception as e:
        log_warning(f'Failed to get your ssid | {e}')
        return f,'Failed to get your ssid'
    return f,ss

app=Flask(__name__,template_folder=os.path.join(APPROOT,"templates"),static_folder=os.path.join(APPROOT,"static"))
app.config["AUTH"]="local"
app.secret_key = secrets.token_hex(32)
app.config.update(
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=True,
    SESSION_COOKIE_NAME="hosttalk_session",
)

# ---------------------------------------------------------------------------
# Local-only Admin account (auto-generated one-time password per startup,
# strictly restricted to direct https://127.0.0.1:6767 requests)
# ---------------------------------------------------------------------------
ADMIN_USERNAME = os.getenv("HOSTTALK_ADMIN_USER", "admin")
ADMIN_PASSWORD = secrets.token_urlsafe(12)
ADMIN_PASSWORD_HASH = generate_password_hash(ADMIN_PASSWORD)
ADMIN_BOOT_NONCE = secrets.token_hex(16)
SERVER_START_TS = time.time()
SERVER_SCHEME = "https"

RESERVED_ADMIN_NAMES = {"admin", "адмін", "administrator", "адміністратор"}
_PROXY_HEADERS = (
    "X-Forwarded-For",
    "X-Real-IP",
    "Forwarded",
    "CF-Connecting-IP",
    "True-Client-IP",
    "X-Forwarded-Host",
    "X-Forwarded-Proto",
    "X-Forwarded-Port",
    "Via",
)
_ADMIN_LOGIN_FAILURES = []
_ADMIN_LOGIN_LOCK = threading.Lock()

# ---------------------------------------------------------------------------
# File uploads: root/uzer-files/<username>/
# ---------------------------------------------------------------------------
MAX_FILE_SIZE = int(1.35 * 1024 * 1024 * 1024)  # 1.35 GB
UZER_FILES_ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uzer-files")
os.makedirs(UZER_FILES_ROOT, exist_ok=True)
app.config["MAX_CONTENT_LENGTH"] = MAX_FILE_SIZE

IMAGE_EXTS = {"png","jpg","jpeg","gif","webp","bmp","svg"}
VIDEO_EXTS = {"mp4","webm","mov","mkv","avi"}

def safe_username(name):
    name = "".join(c for c in (name or "") if c.isalnum() or c in ("-","_","."))
    name = name.strip(".")
    return name or "unknown"

def file_kind(filename):
    ext = filename.rsplit(".",1)[-1].lower() if "." in filename else ""
    if ext in IMAGE_EXTS:
        return "image"
    if ext in VIDEO_EXTS:
        return "video"
    return "file"

s=SocketIO(app,cors_allowed_origins="*")

# ---------------------------------------------------------------------------
# Multi-room chat state
# ---------------------------------------------------------------------------
MAX_HISTORY = 50

rooms_data = {}      # room_name -> list of message dicts (history, capped)
sid_rooms = {}        # sid -> { room_name: display_name }  (rooms this connection is in)
rooms_meta = {}        # room_name -> {"has_password": bool, "password_hash": str|None, "created_by": str, "file_token": str}
call_participants = {}  # room_name -> {sid: name}  (who is currently in the voice/video call)
sid_ips = {}            # sid -> real client ip (resolved once, on connect)
sid_client_id = {}      # sid -> browser session client_id (ties HTTP requests to active Socket.IO rooms)
sid_is_admin = {}       # sid -> bool (true only for authenticated https://127.0.0.1:6767 admin)
sid_is_local = {}       # sid -> bool (true only for direct https://127.0.0.1:6767 handshake)
sid_admin_sid = {}      # sid -> admin session token id (for instant revocation on logout)
sid_watching_rooms = {} # sid -> set of room names admin is silently viewing
uploaded_files = {}     # file_id -> {"room": str, "user": str, "disk_name": str, "filename": str, "kind": str, "size": int}
_room_log_lock = threading.Lock()


def is_local_admin_request():
    """Allow admin access ONLY via direct https://127.0.0.1:6767 without tunnels/proxies."""
    remote = (request.remote_addr or "").strip()
    if remote not in ("127.0.0.1", "::ffff:127.0.0.1"):
        return False
    if any(h in request.headers for h in _PROXY_HEADERS):
        return False
    host = (request.headers.get("Host") or "").strip().lower()
    if host != "127.0.0.1:6767":
        return False
    if not request.is_secure:
        return False
    origin = (request.headers.get("Origin") or "").strip().lower()
    if origin and origin != "https://127.0.0.1:6767":
        return False
    return True


def is_admin_authenticated():
    """Verify both direct https://127.0.0.1:6767 origin and active admin session."""
    if not is_local_admin_request():
        return False
    if session.get("is_admin") is not True:
        return False
    nonce = str(session.get("admin_nonce", ""))
    return bool(nonce) and hmac.compare_digest(nonce, ADMIN_BOOT_NONCE)


def _safe_uzer_path(rel_dir, filename=None):
    """Resolve a directory or file inside UZER_FILES_ROOT without allowing traversal."""
    root_real = os.path.realpath(UZER_FILES_ROOT)
    clean_dir = (rel_dir or "").strip().replace("\\", "/")
    if not clean_dir or "/" in clean_dir or clean_dir in (".", ".."):
        return None
    dir_real = os.path.realpath(os.path.join(root_real, clean_dir))
    if not (dir_real == root_real or dir_real.startswith(root_real + os.sep)):
        return None
    if filename is None:
        return dir_real
    clean_file = (filename or "").strip().replace("\\", "/")
    if not clean_file or "/" in clean_file or clean_file in (".", ".."):
        return None
    file_real = os.path.realpath(os.path.join(dir_real, clean_file))
    if not file_real.startswith(dir_real + os.sep):
        return None
    return file_real


def _trigger_shutdown():
    """Stop SocketIO/WSGI server cleanly after HTTP response flushes."""
    def _do_stop():
        time.sleep(0.35)
        try:
            s.stop()
        except Exception:
            pass
        os._exit(0)
    threading.Thread(target=_do_stop, daemon=True).start()


def admin_rooms_snapshot():
    """Return summary of all active rooms for authenticated local admins."""
    out = []
    for room, meta in rooms_meta.items():
        p_count = sum(1 for u_rooms in sid_rooms.values() if room in u_rooms)
        out.append({
            "room": room,
            "has_password": bool(meta.get("has_password")),
            "created_by": meta.get("created_by", ""),
            "participants_count": p_count,
            "call_count": len(call_participants.get(room, {})),
        })
    return out


def broadcast_admin_rooms():
    """Push updated room list to all currently connected authenticated admins."""
    payload = {"rooms": admin_rooms_snapshot()}
    for asid, is_adm in list(sid_is_admin.items()):
        if is_adm:
            s.emit("admin_rooms_list", payload, to=asid, namespace="/")


def forward_to_admin_watchers(room, event_name, payload):
    """Send live room events to admins who have not actively joined the room yet."""
    for asid, is_adm in list(sid_is_admin.items()):
        if is_adm and room not in sid_rooms.get(asid, {}):
            s.emit(event_name, payload, to=asid, namespace="/")


def _promote_admin_to_room(sid, room, preferred_name=None):
    """Formally enter a room and announce to participants when admin writes or joins call."""
    name = (preferred_name or "").strip() or "Admin"
    if len(name) > 30:
        name = name[:30]
    if any(other_rooms.get(room) == name for other_sid, other_rooms in sid_rooms.items() if other_sid != sid):
        name = "Admin"
        if any(other_rooms.get(room) == name for other_sid, other_rooms in sid_rooms.items() if other_sid != sid):
            name = f"Admin_{sid[:4]}"

    join_room(room)
    sid_rooms.setdefault(sid, {})[room] = name
    sid_watching_rooms.get(sid, set()).discard(room)

    join_label = f"[Admin] {name}"
    system_msg = {"system": True, "name": None, "msg": f"{join_label} приєднався до чату", "ts": time.time()}
    push_room_message(room, system_msg)
    emit("message", dict(system_msg, room=room), room=room, include_self=False)
    forward_to_admin_watchers(room, "message", dict(system_msg, room=room))
    emit("joined", {"room": room, "name": name, "is_admin": True})

    write_room_log(room, sid, f"{join_label} приєднався до чату")
    log_activity(f"│ {join_label} {ip_tag(ip_for(sid), _RED)} joined room '{hl(room, _RED)}'")
    broadcast_admin_rooms()
    return name


def safe_room_dir(room):
    """Sanitize a chat room name for use as a directory inside uzer-files."""
    cleaned = "".join(c for c in (room or "") if c.isalnum() or c in ("-", "_", ".", " "))
    cleaned = cleaned.strip(" .")
    if not cleaned or cleaned.upper() in {
        "CON", "PRN", "AUX", "NUL",
        *(f"COM{i}" for i in range(1, 10)),
        *(f"LPT{i}" for i in range(1, 10)),
    }:
        return "room"
    return cleaned


def write_room_log(room, sid, entry):
    """Append a timestamped + IP-tagged log line to uzer-files/<room>/chat.txt."""
    stamp = time.strftime("%Y-%m-%d %H:%M:%S")
    ip = ip_for(sid)
    safe_entry = str(entry).replace("\r\n", "\\n").replace("\r", "\\n").replace("\n", "\\n")
    room_dir = os.path.join(UZER_FILES_ROOT, safe_room_dir(room))
    log_path = os.path.join(room_dir, "chat.txt")
    line = f"[{stamp}] [IP: {ip}] {safe_entry}\n"
    try:
        with _room_log_lock:
            os.makedirs(room_dir, exist_ok=True)
            with open(log_path, "a", encoding="utf-8") as f:
                f.write(line)
    except Exception as e:
        log_error(f"│ Failed to write chat log for '{hl(room, _ORANGE)}': {e}")


def _str_field(data, key):
    val = data.get(key)
    return val.strip() if isinstance(val, str) else ""


def get_client_ip():
    """Best-effort real client IP, even behind a reverse proxy/tunnel like ngrok."""
    xff = request.headers.get("X-Forwarded-For", "")
    if xff:
        # X-Forwarded-For can be a chain "client, proxy1, proxy2" -- first entry is the client
        return xff.split(",")[0].strip()
    real_ip = request.headers.get("X-Real-IP", "")
    if real_ip:
        return real_ip.strip()
    return request.remote_addr or "unknown"


def ip_for(sid):
    return sid_ips.get(sid, "unknown")


def get_room_messages(room):
    return rooms_data.setdefault(room, [])


def push_room_message(room, msg):
    msgs = get_room_messages(room)
    msgs.append(msg)
    rooms_data[room] = msgs[-MAX_HISTORY:]
    return msg


def display_name_for(sid):
    """Best-effort name for logging / admin checks (first room the sid is in)."""
    rooms = sid_rooms.get(sid, {})
    if rooms:
        return next(iter(rooms.values()))
    return sid


def _ensure_client_id():
    """Ensure the browser has an HttpOnly-signed client_id in its Flask session."""
    cid = session.get("client_id")
    if not cid or not isinstance(cid, str):
        cid = secrets.token_hex(16)
        session["client_id"] = cid
    return cid


def _client_in_room(client_id, room):
    """Return True if any active Socket.IO connection for this browser session is in `room`."""
    if not client_id or not room:
        return False
    for sid, u_rooms in sid_rooms.items():
        if room in u_rooms and sid_client_id.get(sid) == client_id:
            return True
    return False


@app.route('/',methods=["GET"])
def w():
    _ensure_client_id()
    local_admin = is_local_admin_request()
    return render_template(
        'index.html',
        is_local_admin=local_admin,
        is_admin=is_admin_authenticated() if local_admin else False,
        admin_username=ADMIN_USERNAME if local_admin else "",
    )


@app.route('/api/session', methods=["POST"])
def ensure_session_route():
    _ensure_client_id()
    return jsonify({"ok": True})


@s.on("connect")
def on_connect():
    sid = request.sid
    sid_rooms[sid] = {}
    ip = get_client_ip()
    sid_ips[sid] = ip
    cid = session.get("client_id")
    if isinstance(cid, str) and cid:
        sid_client_id[sid] = cid
    else:
        emit("refresh_session")
    local_ok = is_local_admin_request()
    admin_ok = is_admin_authenticated() if local_ok else False
    sid_is_local[sid] = local_ok
    sid_is_admin[sid] = admin_ok
    if admin_ok:
        sid_admin_sid[sid] = session.get("admin_sid")
        sid_watching_rooms[sid] = set()
        emit("admin_rooms_list", {"rooms": admin_rooms_snapshot()})
        log_server(f"│ Admin connected ({sid}) {ip_tag(ip, _GREEN)}")
    else:
        log_server(f"│ User connected ({sid}) {ip_tag(ip, _GREEN)}")


@s.on("create_room")
def on_create_room(data):
    data = data if isinstance(data, dict) else {}
    room = _str_field(data, "room")
    name = _str_field(data, "name")
    password = _str_field(data, "password")
    has_password = bool(data.get("has_password")) and bool(password)
    sid = request.sid
    is_admin = bool(sid_is_admin.get(sid))

    if not room or not name:
        emit("create_error", {"error": "Назва чату та ваше ім'я обов'язкові.", "room": room})
        log_warning("│ Rejected create_room: missing room name or username")
        return
    if len(room) > 40 or len(name) > 30:
        emit("create_error", {"error": "Назва чату або ім'я закороткі/задовгі.", "room": room})
        log_warning(f"│ Rejected create_room: room/name too long ('{hl(room, _YELLOW)}')")
        return
    if name.lower() in RESERVED_ADMIN_NAMES and not is_admin:
        emit("create_error", {"error": f"Ім'я '{name}' зарезервоване для адміністратора.", "room": room})
        log_warning(f"│ Rejected create_room: non-admin tried reserved name '{name}' {ip_tag(ip_for(sid), _YELLOW)}")
        return
    if room in rooms_meta:
        emit("create_error", {"error": "Чат з такою назвою вже існує. Скористайтесь 'Приєднатись'.", "room": room})
        log_warning(f"│ {name} tried to create chat '{hl(room, _YELLOW)}' but it already exists")
        return

    rooms_meta[room] = {
        "has_password": has_password,
        "password_hash": generate_password_hash(password) if has_password else None,
        "created_by": name,
        "file_token": uuid.uuid4().hex,
    }

    stamp = time.strftime("%H:%M:%S")
    if has_password:
        log_activity(f"│ [{stamp}] {name} {ip_tag(ip_for(sid), _RED)} created chat '{hl(room, _RED)}' (password: {hl(password, _RED)})")
    else:
        log_activity(f"│ [{stamp}] {name} {ip_tag(ip_for(sid), _RED)} created chat '{hl(room, _RED)}' (no password)")
    write_room_log(room, sid, f"{name} створив чат '{room}'")

    _enter_room(sid, room, name)


@s.on("join_room")
def on_join_room(data):
    data = data if isinstance(data, dict) else {}
    room = _str_field(data, "room")
    name = _str_field(data, "name")
    password = _str_field(data, "password")
    admin_bypass = bool(data.get("admin_bypass"))
    sid = request.sid
    is_admin = bool(sid_is_admin.get(sid))

    if not room or not name:
        emit("join_error", {"error": "Назва чату та ваше ім'я обов'язкові.", "room": room})
        log_warning("│ Rejected join_room: missing room name or username")
        return
    if len(room) > 40 or len(name) > 30:
        emit("join_error", {"error": "Назва чату або ім'я задовгі.", "room": room})
        log_warning(f"│ Rejected join_room: room/name too long ('{hl(room, _YELLOW)}')")
        return
    if name.lower() in RESERVED_ADMIN_NAMES and not is_admin:
        emit("join_error", {"error": f"Ім'я '{name}' зарезервоване для адміністратора.", "room": room})
        log_warning(f"│ Rejected join_room: non-admin tried reserved name '{name}' {ip_tag(ip_for(sid), _YELLOW)}")
        return

    meta = rooms_meta.get(room)
    if not meta:
        emit("join_error", {"error": "Такого чату не існує. Створіть його спочатку.", "room": room})
        log_warning(f"│ {name} tried to join non-existent chat '{hl(room, _YELLOW)}'")
        return
    if meta["has_password"] and not check_password_hash(meta["password_hash"], password):
        if is_admin and (admin_bypass or not password):
            log_activity(f"│ Admin {name} {ip_tag(ip_for(sid), _RED)} bypassed password for chat '{hl(room, _RED)}'")
        else:
            emit("join_error", {"error": "Невірний пароль.", "room": room})
            log_warning(f"│ {name} entered wrong password for chat '{hl(room, _YELLOW)}' (tried: {hl(password, _YELLOW)})")
            return

    user_rooms = sid_rooms.setdefault(sid, {})
    if room in user_rooms:
        emit("join_error", {"error": "Ви вже в цьому чаті.", "room": room})
        log_warning(f"│ {name} tried to re-join chat '{hl(room, _YELLOW)}' they're already in")
        return

    if any(other_rooms.get(room) == name for other_sid, other_rooms in sid_rooms.items() if other_sid != sid):
        emit("join_error", {"error": "Користувач з таким ім'ям вже є в цьому чаті.", "room": room})
        log_warning(f"│ Rejected join_room: duplicate username '{name}' in '{hl(room, _YELLOW)}'")
        return

    _enter_room(sid, room, name)


def _enter_room(sid, room, name):
    """Shared logic: actually place a connection into a room's socket.io group."""
    join_room(room)
    sid_rooms.setdefault(sid, {})[room] = name
    sid_watching_rooms.get(sid, set()).discard(room)
    is_admin = bool(sid_is_admin.get(sid))

    # Send existing history to the person who just joined (only to them)
    emit("history", {"room": room, "messages": get_room_messages(room)})

    join_label = f"[Admin] {name}" if is_admin else name
    system_msg = {"system": True, "name": None, "msg": f"{join_label} приєднався до чату", "ts": time.time()}
    push_room_message(room, system_msg)
    emit("message", dict(system_msg, room=room), room=room, include_self=False)
    forward_to_admin_watchers(room, "message", dict(system_msg, room=room))
    emit("joined", {"room": room, "name": name, "is_admin": is_admin})

    write_room_log(room, sid, f"{join_label} приєднався до чату")
    log_activity(f"│ {join_label} {ip_tag(ip_for(sid), _RED)} joined room '{hl(room, _RED)}'")
    broadcast_admin_rooms()


@s.on("admin_peek_room")
def on_admin_peek_room(data):
    """Let an authenticated local admin view a room's history & live messages silently."""
    data = data if isinstance(data, dict) else {}
    sid = request.sid
    if not sid_is_admin.get(sid):
        emit("admin_error", {"error": "Недостатньо прав."})
        return
    room = _str_field(data, "room")
    if not room or room not in rooms_meta:
        emit("room_closed", {"room": room, "reason": "Такого чату не існує."})
        return
    sid_watching_rooms.setdefault(sid, set()).add(room)
    emit("history", {"room": room, "messages": get_room_messages(room)})


@s.on("leave_room")
def on_leave_room(data):
    data = data if isinstance(data, dict) else {}
    room = _str_field(data, "room")
    sid = request.sid
    user_rooms = sid_rooms.get(sid, {})
    name = user_rooms.pop(room, None)
    if not name:
        sid_watching_rooms.get(sid, set()).discard(room)
        return

    leave_room(room)
    _leave_call(sid, room, notify=True)
    system_msg = {"system": True, "name": None, "msg": f"{name} вийшов з чату", "ts": time.time()}
    push_room_message(room, system_msg)
    emit("message", dict(system_msg, room=room), room=room)
    forward_to_admin_watchers(room, "message", dict(system_msg, room=room))
    write_room_log(room, sid, f"{name} вийшов з чату")
    log_activity(f"│ {name} {ip_tag(ip_for(sid), _RED)} left room '{hl(room, _RED)}'")
    broadcast_admin_rooms()


@s.on("message")
def on_message(data):
    data = data if isinstance(data, dict) else {}
    room = _str_field(data, "room")
    text = _str_field(data, "msg")
    sid = request.sid

    if not room or not text:
        return

    name = sid_rooms.get(sid, {}).get(room)
    if not name:
        if sid_is_admin.get(sid) and room in rooms_meta:
            name = _promote_admin_to_room(sid, room, _str_field(data, "name") or "Admin")
        else:
            return
    if len(text) > 2000:
        text = text[:2000]

    m = {"system": False, "name": name, "is_admin": bool(sid_is_admin.get(sid)), "msg": text, "ts": time.time()}
    push_room_message(room, m)
    payload = dict(m, room=room)
    emit("message", payload, room=room)
    forward_to_admin_watchers(room, "message", payload)
    write_room_log(room, sid, f"{name}: {text}")

    if pref0showall:
        stamp = time.strftime("%H:%M:%S")
        log_activity(f'│ [{stamp}] [{hl(room, _RED)}] {name} {ip_tag(ip_for(sid), _RED)}: {text}')
    else:
        log_activity(f"│ [{hl(room, _RED)}] {name} {ip_tag(ip_for(sid), _RED)} sent a message")


@s.on("file_message")
def on_file_message(data):
    data = data if isinstance(data, dict) else {}
    room = _str_field(data, "room")
    sid = request.sid

    url = _str_field(data, "url")
    if not room or not url:
        return

    name = sid_rooms.get(sid, {}).get(room)
    if not name:
        if sid_is_admin.get(sid) and room in rooms_meta:
            name = _promote_admin_to_room(sid, room, _str_field(data, "name") or "Admin")
        else:
            return

    # Only allow files actually uploaded to this room (blocks arbitrary/javascript: URLs)
    path_only = url.split("?", 1)[0]
    prefix = "/media/"
    if not path_only.startswith(prefix):
        log_warning(f"│ Rejected file_message with invalid URL from '{name}' in '{hl(room, _YELLOW)}'")
        return
    file_id = path_only[len(prefix):].strip("/")
    if not file_id or "/" in file_id:
        return
    file_meta = uploaded_files.get(file_id)
    room_meta = rooms_meta.get(room)
    if not file_meta or not room_meta or file_meta["room"] != room:
        log_warning(f"│ Rejected file_message for unverified file from '{name}' in '{hl(room, _YELLOW)}'")
        return

    canonical_url = f"/media/{file_id}"
    m = {
        "system": False,
        "name": name,
        "is_admin": bool(sid_is_admin.get(sid)),
        "msg": None,
        "ts": time.time(),
        "file": {
            "url": canonical_url,
            "filename": file_meta["filename"],
            "kind": file_meta["kind"],
            "size": file_meta["size"],
        },
    }
    push_room_message(room, m)
    payload = dict(m, room=room)
    emit("message", payload, room=room)
    forward_to_admin_watchers(room, "message", payload)

    write_room_log(
        room,
        sid,
        f'{name} скинув файл: {file_meta["filename"]} ({file_meta["size"]} B, {file_meta["kind"]}) -> {file_meta["user"]}/{file_meta["disk_name"]}',
    )
    stamp = time.strftime("%H:%M:%S")
    log_file(f'│ [{stamp}] [{hl(room, _PURPLE)}] {name} {ip_tag(ip_for(sid), _PURPLE)} sent a file: {file_meta["filename"]}')


def _leave_call(sid, room, notify=True):
    participants = call_participants.get(room)
    if not participants or sid not in participants:
        return
    del participants[sid]
    if not participants:
        call_participants.pop(room, None)
    if notify:
        s.emit("call_user_left", {"room": room, "sid": sid}, to=room, namespace="/")


@s.on("call_join")
def on_call_join(data):
    data = data if isinstance(data, dict) else {}
    room = _str_field(data, "room")
    sid = request.sid
    name = sid_rooms.get(sid, {}).get(room)
    if not name:
        if sid_is_admin.get(sid) and room in rooms_meta:
            name = _promote_admin_to_room(sid, room, _str_field(data, "name") or "Admin")
        else:
            return

    existing = call_participants.setdefault(room, {})
    others = [{"sid": psid, "name": pname} for psid, pname in existing.items()]
    existing[sid] = name

    emit("call_participants", {"room": room, "participants": others})
    emit("call_user_joined", {"room": room, "sid": sid, "name": name}, room=room, include_self=False)

    stamp = time.strftime("%H:%M:%S")
    log_activity(f"│ [{stamp}] {name} {ip_tag(ip_for(sid), _RED)} joined the call in '{hl(room, _RED)}'")


@s.on("call_leave")
def on_call_leave(data):
    data = data if isinstance(data, dict) else {}
    room = _str_field(data, "room")
    sid = request.sid
    name = sid_rooms.get(sid, {}).get(room, sid)
    _leave_call(sid, room, notify=True)
    stamp = time.strftime("%H:%M:%S")
    log_activity(f"│ [{stamp}] {name} {ip_tag(ip_for(sid), _RED)} left the call in '{hl(room, _RED)}'")


@s.on("call_signal")
def on_call_signal(data):
    """Relay WebRTC offer/answer/ICE-candidate messages directly between two peers."""
    data = data if isinstance(data, dict) else {}
    to_sid = _str_field(data, "to")
    room = _str_field(data, "room")
    sid = request.sid
    name = sid_rooms.get(sid, {}).get(room)
    participants = call_participants.get(room, {})
    if not name or not to_sid or sid not in participants or to_sid not in participants:
        return
    payload = dict(data)
    payload["from"] = sid
    payload["fromName"] = name
    emit("call_signal", payload, room=to_sid)


@s.on("disconnect")
def on_disconnect():
    sid = request.sid
    ip = ip_for(sid)
    user_rooms = sid_rooms.pop(sid, {})
    for room, name in user_rooms.items():
        leave_room(room)
        _leave_call(sid, room, notify=True)
        system_msg = {"system": True, "name": None, "msg": f"{name} відключився", "ts": time.time()}
        push_room_message(room, system_msg)
        emit("message", dict(system_msg, room=room), room=room)
        forward_to_admin_watchers(room, "message", dict(system_msg, room=room))
        write_room_log(room, sid, f"{name} відключився")
    log_server(f"│ User disconnected ({sid}) {ip_tag(ip, _GREEN)}")
    sid_ips.pop(sid, None)
    sid_client_id.pop(sid, None)
    sid_is_admin.pop(sid, None)
    sid_is_local.pop(sid, None)
    sid_admin_sid.pop(sid, None)
    sid_watching_rooms.pop(sid, None)
    if user_rooms:
        broadcast_admin_rooms()


@app.errorhandler(413)
def handle_file_too_large(_err):
    return jsonify({"error": "Файл занадто великий (макс. 1.35 ГБ)."}), 413


@app.route('/upload', methods=['POST'])
def upload_file():
    sid = (request.form.get('sid') or '').strip()
    room = (request.form.get('room') or '').strip()
    f = request.files.get('file')

    if not f or f.filename == '' or not room:
        log_warning(f"│ Rejected file upload: missing file or room")
        return jsonify({"error": "Файл, ім'я та назва групи обов'язкові"}), 400

    session_name = sid_rooms.get(sid, {}).get(room)
    room_meta = rooms_meta.get(room)
    if not room_meta:
        log_warning(f"│ Rejected unauthorized file upload to '{hl(room, _YELLOW)}'")
        return jsonify({"error": "Ви не в цьому чаті."}), 403
    if not session_name:
        if sid_is_admin.get(sid) and is_admin_authenticated():
            session_name = (request.form.get('name') or '').strip() or "Admin"
        else:
            log_warning(f"│ Rejected unauthorized file upload to '{hl(room, _YELLOW)}'")
            return jsonify({"error": "Ви не в цьому чаті."}), 403

    # Verify the HTTP upload comes from the same browser session as `sid`
    req_cid = session.get("client_id")
    sock_cid = sid_client_id.get(sid)
    if sock_cid and req_cid != sock_cid:
        log_warning(f"│ Rejected file upload with mismatched session for '{hl(room, _YELLOW)}'")
        return jsonify({"error": "Помилка сесії. Оновіть сторінку."}), 403

    username = safe_username(session_name)
    user_dir = os.path.join(UZER_FILES_ROOT, username)
    os.makedirs(user_dir, exist_ok=True)

    raw_name = os.path.basename(f.filename).strip()
    display_name = "".join(c for c in raw_name if ord(c) >= 32)[:200] or "file"
    disk_name = secure_filename(f.filename) or "file"
    unique_name = f"{uuid.uuid4().hex}_{disk_name}"
    save_path = os.path.join(user_dir, unique_name)
    f.save(save_path)

    size = os.path.getsize(save_path)
    kind = file_kind(display_name)
    file_id = secrets.token_urlsafe(16)
    uploaded_files[file_id] = {
        "room": room,
        "user": username,
        "disk_name": unique_name,
        "filename": display_name,
        "kind": kind,
        "size": size,
    }

    return jsonify({
        "url": f"/media/{file_id}",
        "filename": display_name,
        "kind": kind,
        "size": size,
    })


@app.route('/media/<file_id>')
def serve_media(file_id):
    file_meta = uploaded_files.get(file_id)
    if not file_meta:
        return jsonify({"error": "Файл не знайдено."}), 404
    room = file_meta["room"]
    if room not in rooms_meta:
        return jsonify({"error": "Доступ заборонено."}), 403

    client_id = session.get("client_id")
    if not (_client_in_room(client_id, room) or is_admin_authenticated()):
        log_warning(
            f"│ Blocked direct media access to '{file_id}' (room='{hl(room, _YELLOW)}') "
            f"from {ip_tag(get_client_ip(), _YELLOW)}"
        )
        return jsonify({"error": "Доступ заборонено: ви не в цьому чаті."}), 403

    fpath = _safe_uzer_path(file_meta["user"], file_meta["disk_name"])
    if not fpath or not os.path.isfile(fpath):
        return jsonify({"error": "Файл не знайдено."}), 404

    resp = send_from_directory(
        os.path.dirname(fpath),
        os.path.basename(fpath),
        download_name=file_meta["filename"],
    )
    resp.headers["Cache-Control"] = "private, no-store"
    return resp


@app.route('/api/ip')
def ip():
    ip,ssid=cityboii()
    return jsonify({"ip": ip,
                     "ssid":ssid})


# ---------------------------------------------------------------------------
# Admin routes (strictly accessible ONLY via https://127.0.0.1:6767)
# ---------------------------------------------------------------------------
def _require_local_admin_page():
    if not is_local_admin_request():
        log_warning(
            f"│ Blocked non-local /admin access from {ip_tag(get_client_ip(), _YELLOW)} "
            f"(remote={request.remote_addr}, host={request.headers.get('Host', '')}, scheme={request.scheme})"
        )
        return (
            "<!DOCTYPE html><html lang='uk'><head><meta charset='UTF-8'><title>403</title></head>"
            "<body style='background:#0f1115;color:#e7e9ee;font-family:sans-serif;display:flex;"
            "align-items:center;justify-content:center;height:100vh;margin:0'>"
            "<div style='background:#171a21;border:1px solid #262b36;padding:24px;border-radius:12px;max-width:420px;text-align:center'>"
            "<h2 style='margin-top:0;color:#ff6b6b'>403 — Доступ заборонено</h2>"
            "<p>Вхід до адмін-акаунту дозволений <b>тільки</b> через <code>https://127.0.0.1:6767</code> без проксі та тунелів.</p>"
            "</div></body></html>",
            403,
        )
    return None


def _require_local_admin_api(require_auth=True):
    if not is_local_admin_request():
        log_warning(
            f"│ Blocked non-local admin API access from {ip_tag(get_client_ip(), _YELLOW)} "
            f"(remote={request.remote_addr}, host={request.headers.get('Host', '')}, scheme={request.scheme})"
        )
        return jsonify({"error": "Доступ дозволено лише через https://127.0.0.1:6767"}), 403
    if require_auth and not is_admin_authenticated():
        return jsonify({"error": "Потрібна авторизація адміністратора."}), 401
    return None


@app.route('/admin', methods=['GET'])
def admin_page():
    denied = _require_local_admin_page()
    if denied:
        return denied
    return render_template(
        'admin.html',
        is_admin=is_admin_authenticated(),
        admin_username=ADMIN_USERNAME,
    )


@app.route('/api/admin/status', methods=['GET'])
def admin_status():
    denied = _require_local_admin_api(require_auth=False)
    if denied:
        return denied
    authed = is_admin_authenticated()
    return jsonify({
        "local": True,
        "authenticated": authed,
        "username": ADMIN_USERNAME if authed else None,
    })


@app.route('/api/admin/login', methods=['POST'])
def admin_login():
    denied = _require_local_admin_api(require_auth=False)
    if denied:
        return denied

    now = time.time()
    with _ADMIN_LOGIN_LOCK:
        _ADMIN_LOGIN_FAILURES[:] = [t for t in _ADMIN_LOGIN_FAILURES if now - t < 60]
        if len(_ADMIN_LOGIN_FAILURES) >= 5:
            return jsonify({"error": "Забагато невдалих спроб. Зачекайте 1 хвилину."}), 429

    data = request.get_json(silent=True) or {}
    username = str(data.get("username") or "").strip()
    password = str(data.get("password") or "")

    valid_user = hmac.compare_digest(username, ADMIN_USERNAME)
    valid_pass = check_password_hash(ADMIN_PASSWORD_HASH, password) if password else False
    if not (valid_user and valid_pass):
        with _ADMIN_LOGIN_LOCK:
            _ADMIN_LOGIN_FAILURES.append(now)
        log_warning(f"│ Failed admin login attempt from {ip_tag(request.remote_addr, _YELLOW)} (user='{username}')")
        return jsonify({"error": "Невірний логін або пароль."}), 401

    with _ADMIN_LOGIN_LOCK:
        _ADMIN_LOGIN_FAILURES.clear()

    session.clear()
    session["is_admin"] = True
    session["admin_nonce"] = ADMIN_BOOT_NONCE
    session["admin_sid"] = secrets.token_hex(16)
    session["admin_user"] = ADMIN_USERNAME
    log_server(f"│ Admin '{ADMIN_USERNAME}' logged in via https://127.0.0.1:6767")
    return jsonify({"ok": True, "username": ADMIN_USERNAME})


@app.route('/api/admin/logout', methods=['POST'])
def admin_logout():
    denied = _require_local_admin_api(require_auth=False)
    if denied:
        return denied
    admin_sid = session.get("admin_sid")
    if admin_sid:
        for sid, mapped in list(sid_admin_sid.items()):
            if mapped == admin_sid:
                sid_is_admin[sid] = False
                sid_admin_sid.pop(sid, None)
                sid_watching_rooms.pop(sid, None)
    session.clear()
    log_server("│ Admin logged out")
    return jsonify({"ok": True})


@app.route('/api/admin/overview', methods=['GET'])
def admin_overview():
    denied = _require_local_admin_api(require_auth=True)
    if denied:
        return denied

    rooms_list = []
    for room, meta in rooms_meta.items():
        participants = []
        call_map = call_participants.get(room, {})
        for sid, u_rooms in sid_rooms.items():
            if room in u_rooms:
                participants.append({
                    "sid": sid,
                    "name": u_rooms[room],
                    "ip": ip_for(sid),
                    "is_admin": bool(sid_is_admin.get(sid)),
                    "in_call": sid in call_map,
                })
        rooms_list.append({
            "room": room,
            "created_by": meta.get("created_by", ""),
            "has_password": bool(meta.get("has_password")),
            "messages_count": len(rooms_data.get(room, [])),
            "call_count": len(call_map),
            "participants": participants,
        })

    clients_list = []
    for sid, ip_addr in sid_ips.items():
        u_rooms = sid_rooms.get(sid, {})
        clients_list.append({
            "sid": sid,
            "ip": ip_addr,
            "is_admin": bool(sid_is_admin.get(sid)),
            "is_local": bool(sid_is_local.get(sid)),
            "rooms": [{"room": r, "name": n} for r, n in u_rooms.items()],
        })

    lan_ip, ssid = cityboii()
    return jsonify({
        "server": {
            "uptime": int(time.time() - SERVER_START_TS),
            "connections": len(sid_ips),
            "rooms_count": len(rooms_meta),
            "calls_count": len(call_participants),
            "ip": lan_ip,
            "ssid": ssid,
            "pref_admin_to_all": bool(pref0admintoall),
            "pref_show_all": bool(pref0showall),
            "admin_username": ADMIN_USERNAME,
        },
        "rooms": rooms_list,
        "clients": clients_list,
    })


@app.route('/api/admin/kick', methods=['POST'])
def admin_kick():
    denied = _require_local_admin_api(require_auth=True)
    if denied:
        return denied
    data = request.get_json(silent=True) or {}
    target_sid = str(data.get("sid") or "").strip()
    room = str(data.get("room") or "").strip()
    if not target_sid:
        return jsonify({"error": "Не вказано sid користувача."}), 400
    if target_sid not in sid_rooms:
        return jsonify({"error": "Користувач вже відключений."}), 404

    user_rooms = sid_rooms.get(target_sid, {})
    target_rooms = [room] if room else list(user_rooms.keys())
    kicked_from = []
    for r in target_rooms:
        target_name = user_rooms.pop(r, None)
        if not target_name:
            continue
        try:
            s.server.leave_room(target_sid, r, namespace="/")
        except Exception:
            pass
        _leave_call(target_sid, r, notify=True)
        system_msg = {"system": True, "name": None, "msg": f"{target_name} був виключений адміністратором", "ts": time.time()}
        push_room_message(r, system_msg)
        s.emit("message", dict(system_msg, room=r), to=r, namespace="/")
        forward_to_admin_watchers(r, "message", dict(system_msg, room=r))
        s.emit("kicked", {"room": r, "reason": "Вас виключив адміністратор."}, to=target_sid, namespace="/")
        write_room_log(r, target_sid, f"{target_name} був виключений адміністратором")
        log_warning(f"│ Admin kicked '{target_name}' ({target_sid}) {ip_tag(ip_for(target_sid), _YELLOW)} from '{hl(r, _YELLOW)}'")
        kicked_from.append(r)

    if not kicked_from:
        return jsonify({"error": "Користувача не знайдено у вказаній кімнаті."}), 404
    broadcast_admin_rooms()
    return jsonify({"ok": True, "kicked_from": kicked_from})


@app.route('/api/admin/delete_room', methods=['POST'])
def admin_delete_room():
    denied = _require_local_admin_api(require_auth=True)
    if denied:
        return denied
    data = request.get_json(silent=True) or {}
    room = str(data.get("room") or "").strip()
    if not room or room not in rooms_meta:
        return jsonify({"error": "Кімнату не знайдено."}), 404

    s.emit("room_closed", {"room": room, "reason": "Чат закрито адміністратором."}, to=room, namespace="/")
    for asid, is_adm in list(sid_is_admin.items()):
        if is_adm and room not in sid_rooms.get(asid, {}):
            s.emit("room_closed", {"room": room, "reason": "Чат закрито адміністратором."}, to=asid, namespace="/")
            sid_watching_rooms.get(asid, set()).discard(room)
    for sid, u_rooms in list(sid_rooms.items()):
        if room in u_rooms:
            u_rooms.pop(room, None)
            try:
                s.server.leave_room(sid, room, namespace="/")
            except Exception:
                pass
    call_participants.pop(room, None)
    rooms_meta.pop(room, None)
    rooms_data.pop(room, None)
    for k in [k for k, v in uploaded_files.items() if v.get("room") == room]:
        uploaded_files.pop(k, None)

    log_warning(f"│ Admin deleted room '{hl(room, _YELLOW)}'")
    broadcast_admin_rooms()
    return jsonify({"ok": True})


@app.route('/api/admin/settings', methods=['POST'])
def admin_settings():
    global pref0admintoall, pref0showall
    denied = _require_local_admin_api(require_auth=True)
    if denied:
        return denied
    data = request.get_json(silent=True) or {}
    if "pref_admin_to_all" in data:
        pref0admintoall = bool(data["pref_admin_to_all"])
    if "pref_show_all" in data:
        pref0showall = bool(data["pref_show_all"])
    log_server(f"│ Admin updated settings: pref_admin_to_all={pref0admintoall}, pref_show_all={pref0showall}")
    return jsonify({"ok": True, "pref_admin_to_all": pref0admintoall, "pref_show_all": pref0showall})


@app.route('/api/admin/logs', methods=['GET'])
def admin_list_logs():
    denied = _require_local_admin_api(require_auth=True)
    if denied:
        return denied
    entries = []
    if os.path.isdir(UZER_FILES_ROOT):
        for name in sorted(os.listdir(UZER_FILES_ROOT)):
            dpath = _safe_uzer_path(name)
            if not dpath or not os.path.isdir(dpath):
                continue
            log_file_path = os.path.join(dpath, "chat.txt")
            has_log = os.path.isfile(log_file_path)
            log_size = os.path.getsize(log_file_path) if has_log else 0
            files = []
            for fname in sorted(os.listdir(dpath)):
                if fname == "chat.txt":
                    continue
                fpath = os.path.join(dpath, fname)
                if os.path.isfile(fpath):
                    files.append({"name": fname, "size": os.path.getsize(fpath)})
            entries.append({
                "dir": name,
                "has_log": has_log,
                "log_size": log_size,
                "files": files,
            })
    return jsonify({"entries": entries})


@app.route('/api/admin/logs/view', methods=['GET'])
def admin_view_log():
    denied = _require_local_admin_api(require_auth=True)
    if denied:
        return denied
    rel_dir = request.args.get("dir", "")
    fpath = _safe_uzer_path(rel_dir, "chat.txt")
    if not fpath or not os.path.isfile(fpath):
        return jsonify({"error": "Лог не знайдено."}), 404
    with open(fpath, "r", encoding="utf-8", errors="replace") as f:
        lines = f.readlines()
    tail = "".join(lines[-500:])
    return jsonify({"dir": rel_dir, "content": tail, "total_lines": len(lines)})


@app.route('/api/admin/files/download', methods=['GET'])
def admin_download_file():
    denied = _require_local_admin_api(require_auth=True)
    if denied:
        return denied
    rel_dir = request.args.get("dir", "")
    fname = request.args.get("file", "")
    fpath = _safe_uzer_path(rel_dir, fname)
    if not fpath or not os.path.isfile(fpath):
        return jsonify({"error": "Файл не знайдено."}), 404
    return send_from_directory(os.path.dirname(fpath), os.path.basename(fpath), as_attachment=True)


@app.route('/api/admin/files/delete', methods=['POST'])
def admin_delete_file():
    denied = _require_local_admin_api(require_auth=True)
    if denied:
        return denied
    data = request.get_json(silent=True) or {}
    rel_dir = str(data.get("dir") or "")
    fname = str(data.get("file") or "")
    fpath = _safe_uzer_path(rel_dir, fname)
    if not fpath or not os.path.isfile(fpath):
        return jsonify({"error": "Файл не знайдено."}), 404
    os.remove(fpath)
    for fid in [k for k, v in uploaded_files.items() if v.get("user") == rel_dir and v.get("disk_name") == fname]:
        uploaded_files.pop(fid, None)
    log_warning(f"│ Admin deleted file '{rel_dir}/{fname}'")
    return jsonify({"ok": True})


@s.on("shut")
def off():
    sid = request.sid
    name = display_name_for(sid)
    if sid_is_admin.get(sid) or pref0admintoall:
        log_server(f"│ {name} shut down the server.")
        _trigger_shutdown()
    else:
        log_warning(f"│ {name} tried to shut down the server.")
        log_warning(f"│ Permission denied. {name} doesnt have the permission to shut down the server down")
        emit("admin_error", {"error": "Недостатньо прав для вимкнення сервера."})


def install_quiet_ssl_handler():
    """Suppress harmless client TLS-rejection tracebacks in eventlet (e.g. self-signed cert alerts)."""
    try:
        import eventlet.wsgi
    except Exception:
        return
    orig_process = eventlet.wsgi.Server.process_request
    benign_reasons = (
        "SSLV3_ALERT_CERTIFICATE_UNKNOWN",
        "SSLV3_ALERT_BAD_CERTIFICATE",
        "TLSV1_ALERT_UNKNOWN_CA",
        "UNEXPECTED_EOF_WHILE_READING",
        "HTTP_REQUEST",
        "WRONG_VERSION_NUMBER",
        "EOF_OCCURRED_IN_VIOLATION_OF_PROTOCOL",
    )

    def _quiet_process_request(self, conn_state):
        try:
            return orig_process(self, conn_state)
        except ssl.SSLError as e:
            msg = str(e)
            reason = getattr(e, "reason", "") or ""
            if any(b in msg or b in reason for b in benign_reasons) or isinstance(e, ssl.SSLEOFError):
                try:
                    conn_state[1].close()
                except Exception:
                    pass
                return
            raise
        except (ConnectionResetError, BrokenPipeError):
            try:
                conn_state[1].close()
            except Exception:
                pass
            return

    eventlet.wsgi.Server.process_request = _quiet_process_request


def open_browser_quietly(url):
    """Open URL in browser without printing GUI/exo-open errors on headless Linux."""
    try:
        if platform.system() == "Linux":
            if not (os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
                return
            subprocess.Popen(
                [sys.executable, "-c", "import webbrowser, sys; webbrowser.open_new_tab(sys.argv[1])", url],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                stdin=subprocess.DEVNULL,
            )
        else:
            webbrowser.open_new_tab(url)
    except Exception:
        pass


if __name__=='__main__':
    if platform.system()=="Windows":
        if consolepi():
            hideall()
        threading.Thread(target=trayIC,daemon=True).start()

    print(
        f"""
{_GREEN}`7MMF'      `7MMF'                  mm    MMP""MM""YMM        `7MM  `7MM
  MM          MM                    MM    P'   MM   `7          MM    MM
  MM          MM   ,pW"Wq. ,pP"Ybd mmMMmm      MM      ,6"Yb.    MM    MM  ,MP'
  MMmmmmmmMM   MM  6W'   `Wb8I   `"  MM        MM     8)   MM    MM    MM ;Y
  MM          MM  8M     M8`YMMMa.  MM        MM      ,pm9MM    MM    MM;Mm
  MM          MM  YA.   ,A9L.   I8  MM        MM     8M   MM    MM    MM `Mb.
.JMML.      .JMML. `Ybmd9' M9mmmP'  `Mbmo   .JMML.   `Moo9^Yo..JMML..JMML. YA.

{HOSTTALK0INFO0VER}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━{_RESET}
""")
    sss,ssss=cityboii()

    try:
        cert_path, key_path = ensure_self_signed_cert()
        ssl_kwargs = {"certfile": cert_path, "keyfile": key_path}
        scheme = "https"
    except Exception as e:
        log_error(f"│ WARNING: couldn't set up HTTPS ({e}). Falling back to plain HTTP —")
        log_error(f"│ mic/camera access will only work for the host (localhost).")
        ssl_kwargs = {}
        scheme = "http"

    SERVER_SCHEME = scheme
    app.config["SESSION_COOKIE_SECURE"] = (scheme == "https")

    log_server(f"│ Server : running ({'HTTPS, self-signed certificate' if scheme == 'https' else 'HTTP'})")
    log_server(f"│ Local access : {scheme}://127.0.0.1:6767/")
    log_server(f"│ Lan access (other devices/wifi): {scheme}://{sss}:6767/")
    log_server(f"│ Wifi SSID : {ssss}")
    log_server(" ")
    log_server(f"│ Admin panel    : https://127.0.0.1:6767/admin")
    log_server(f"│ Admin login    : {hl(ADMIN_USERNAME, _GREEN)}")
    log_server(f"│ Admin password : {hl(ADMIN_PASSWORD, _GREEN)}")
    log_server("│ (Адмін-акаунт доступний ТІЛЬКИ через https://127.0.0.1:6767)")
    log_server(" ")
    if scheme == "https":
        log_server("│ ПЕРШИЙ РАЗ браузер покаже попередження 'З'єднання не приватне' —")
        log_server("│ це нормально (самопідписаний сертифікат). Тисни 'Додатково' -> 'Перейти на сайт'.")
        log_server(" ")
    log_server(f"│ Opening : {scheme}://{sss}:6767/")
    open_browser_quietly(f'{scheme}://{sss}:6767/')
    print('')

    install_quiet_ssl_handler()
    s.run(app,host="0.0.0.0",port=6767,debug=False,**ssl_kwargs)
