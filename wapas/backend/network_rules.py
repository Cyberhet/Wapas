"""Deterministic scam signals for the W.A.P.A.S. Network API.

The message rules are a Python port of `engine/src/scam_check.ts` (the browser's
"Who sent that message?" check), so the website, Android, extension and API flag
the same words. `test_network.py` runs a parity check against the TypeScript
engine when Node is available. This is a rule-based check, not an AI model: it
can miss scams and can flag genuine messages.
"""
from __future__ import annotations

import ipaddress
import re
from typing import Any
from urllib.parse import urlsplit, urlunsplit

ENGINE = "deterministic-rules"
ENGINE_VERSION = "net-1"
MAX_TEXT = 5000
DISCLAIMER = "Rule-based check. It can miss scams and can flag genuine messages."
DISCLAIMER_HI = "यह नियमों पर आधारित जाँच है। यह धोखाधड़ी चूक सकती है और असली संदेश को भी चिह्नित कर सकती है।"

I = re.I

# ── message rules (ported from engine/src/scam_check.ts) ─────────────────────
NEG_BEFORE = [
    re.compile(r"(?:do not|don'?t|dont|never|not to|kabhi(?: bhi)?)\s+(?:ever\s+)?$", I),
    re.compile(r"\b(?:no (?:bank|one|official|employee|company|agent)|never asks?|will never|won'?t ever|does not ask|doesn'?t ask)\b[^.!?\n]{0,45}$", I),
    re.compile(r"\b(?:fraudsters?|scammers?|criminals|cheats)\b[^.!?\n]{0,60}$", I),
]
NEG_INSIDE = re.compile(r"\b(?:not|never|mat|na|nahi|nahin|kabhi)\b(?!\s+to\b)|(?:^|\s)(?:न|मत|नहीं)(?=\s|$)", I)


def _around(text: str, start: int, end: int, before: int, after: int) -> str:
    return text[max(0, start - before):min(len(text), end + after)].lower()


def _not_negated(text: str, start: int, end: int) -> bool:
    before = text[max(0, start - 72):start]
    return not any(r.search(before) for r in NEG_BEFORE) and not NEG_INSIDE.search(text[start:end])


def _not_warned_against(text: str, start: int, _end: int) -> bool:
    return not re.search(r"\b(?:beware|fake|fraudulent|bogus|never trust|don'?t trust|do not trust)\b|सावधान|फर्जी",
                         text[max(0, start - 50):start], I)


def _not_near_secret(text: str, start: int, end: int) -> bool:
    return not re.search(r"\b(otp|pin|cvv|password)\b|ओटीपी|पिन", _around(text, start, end, 40, 40))


SECRET = r"(?:otp|one[- ]time password|upi pin|m-?pin|atm pin|pin(?! ?code)|cvv|password|passcode|(?:verification|whatsapp|security|secret|login|\d[- ]digit) code)"
SAY = r"(?:batao|bata do|bata dijiye|bataiye|bataye|batayein|bhejo|bhej do|bhejiye|bhejein|de do|dijiye|share karo|share kar do|share kijiye|share karein|forward karo|forward kar do|bolo|boliye|padh ke sunao)"


def _r(*patterns: str, flags: int = I) -> list[re.Pattern]:
    return [re.compile(p, flags) for p in patterns]


RULES: list[dict[str, Any]] = [
    {"id": "ask_secret", "weight": 70, "critical": True, "guard": _not_negated, "re": _r(
        rf"\b(?:share|send|tell|give|forward|read out|provide|whatsapp)\b[^.!?\n]{{0,30}}?\b{SECRET}\b",
        rf"\b{SECRET}\b[^.!?\n]{{0,30}}?\b{SAY}\b",
        r"\b(?:send|forward|tell|share)\b (?:me |us )?(?:back )?(?:the|that|this) (?:\d[- ]digit )?code\b",
        r"(?:ओटीपी|OTP|पिन|PIN|पासवर्ड)[^।.!?\n]{0,30}?(?:बताएं|बताइए|बताओ|बता दो|बता दीजिए|भेजें|भेजो|भेज दो|शेयर करें|दे दो|दीजिए)")},
    {"id": "pin_to_receive", "weight": 70, "critical": True, "re": _r(
        r"\b(?:enter|put|type|daalo|dalo|daaliye|daal do|dale)\b[^.!?\n]{0,25}?\b(?:upi )?pin\b[^.!?\n]{0,45}?\b(?:receive|get|credit|credited|milenge|milega|aayenge|aa jayenge|refund|cashback|prize|reward)",
        r"\b(?:receive|get|claim)\b[^.!?\n]{0,35}?\b(?:money|amount|payment|refund|cashback|prize|reward)\b[^.!?\n]{0,35}?\b(?:enter|put|type)\b[^.!?\n]{0,15}?\bpin\b",
        r"\bpin\b[^.!?\n]{0,10}?\b(?:daalo|dalo|daaliye|daal do|dale|enter karo|enter karein|enter kare)\b[^.!?\n]{0,45}?\b(?:receive|credit|milenge|milega|aayenge|aa jayenge|aa jaenge)",
        r"\b(?:paise|paisa|money|amount|payment)\b[^.!?\n]{0,15}?\b(?:lene|pane|receive karne)\b[^.!?\n]{0,10}?\bke liye\b[^.!?\n]{0,15}?\bpin\b",
        r"(?:पिन|PIN)[^।\n]{0,30}?(?:डालें|डालो|डाल दो)[^।\n]{0,30}?(?:मिलेंगे|मिलेगा|आ जाएंगे)")},
    {"id": "collect_request", "weight": 40, "re": _r(
        r"\b(?:approve|accept|pay)\b[^.!?\n]{0,30}?\b(?:collect )?(?:request|req)\b",
        r"\brequest\b[^.!?\n]{0,20}?\b(?:approve|accept) (?:karo|kar do|kijiye|karein)\b")},
    {"id": "mistake_return", "weight": 30, "re": _r(
        r"\b(?:by mistake|wrongly (?:sent|transferred|credited)|galti se|accidentally (?:sent|transferred))\b", r"गलती से")},
    {"id": "remote_app", "weight": 65, "critical": True, "guard": _not_negated, "re": _r(
        r"\b(?:any ?desk|team ?viewer|quick ?support|rust ?desk|airdroid|screen ?shar(?:e|ing)|share (?:your|apni|apna) screen)\b")},
    {"id": "install_app", "weight": 30, "re": _r(
        r"\b(?:install|download)\b[^.!?\n]{0,30}?\b(?:app|apk|application|file)\b", r"\b[\w-]+\.apk\b")},
    {"id": "police_threat", "weight": 65, "critical": True, "theme": True, "re": _r(
        r"\bdigital(?:ly)? (?:arrest|custody)\b",
        r"\b(?:arrest warrant|money laundering|drugs? (?:in|found in|inside) (?:your|the|a) (?:parcel|package|courier)|illegal (?:parcel|items|passports?)|under investigation)\b",
        r"\b(?:cbi|ncb|narcotics|customs (?:officer|department)|cyber ?(?:crime )?police|crime branch|enforcement directorate|trai|(?:mumbai|delhi) police)\b[^.!?\n]{0,80}?\b(?:arrest|warrant|case|fir|illegal|drugs|laundering|disconnect|blocked|video call|stay on (?:the )?call)",
        r"डिजिटल अरेस्ट|गिरफ्तार|गिरफ़्तार|वारंट|मनी लॉन्ड्रिंग")},
    {"id": "recovery_offer", "weight": 50, "guard": _not_warned_against, "re": _r(
        r"\b(?:recover|get back|return|refund|wapas (?:dila|kara|la))\w*\b[^.!?\n]{0,40}?\b(?:lost|stolen|fraud|scam|scammed|cheated|frozen|blocked|hold)\b[^.!?\n]{0,25}?\b(?:money|amount|funds|paise|paisa|rakam)\b",
        r"\b(?:money|amount|funds|paise|paisa|rakam)\b[^.!?\n]{0,30}?\b(?:wapas|vapas)\b[^.!?\n]{0,25}?\b(?:dila|kara|mil|la)\w*",
        r"\b(?:lost|stolen|fraud|scammed|cheated|frozen|blocked|held)\b[^.!?\n]{0,15}?\b(?:money|amount|funds)\b[^.!?\n]{0,40}?\b(?:returned|refunded|recovered|released|credited back)\b",
        r"\b(?:recovery|refund|claim) (?:agents?|officers?|team|department|cell|specialists?|experts?)\b",
        r"(?:पैसे|रकम|राशि)[^।\n]{0,25}?(?:वापस)[^।\n]{0,25}?(?:दिला|करा|मिल)")},
    {"id": "account_threat", "weight": 45, "theme": True,
     "guard": lambda t, s, e: not re.search(r"as (?:per )?(?:your )?request|as requested|at your request", _around(t, s, e, 40, 40)),
     "re": _r(
        r"\b(?:kyc|pan|aadhaa?r|re-?kyc)\b[^.!?\n]{0,40}?\b(?:expire[ds]?|expiring|pending|suspend(?:ed)?|block(?:ed)?|deactivat(?:e|ed)|band|not (?:updated|linked|verified)|update (?:now|immediately|your|kare|karein|karo|kijiye|karne|karna|today)|will be)\b",
        r"\b(?:your|aapka|aapke|ur)\b[^.!?\n]{0,25}?\b(?:account|a\/c|card|wallet|sim|number|khata)\b[^.!?\n]{0,30}?\b(?:will be|has been|is being|is|ho jayega|ho jaega|hoga|kar diya jayega)\b[^.!?\n]{0,15}?\b(?:block(?:ed)?|suspend(?:ed)?|deactivat(?:ed)?|frozen|freeze|band|closed|disconnect(?:ed)?|terminated)\b",
        r"\b(?:aapka|aapke|apka|apke|tumhara)\b[^.!?\n]{0,25}?\b(?:account|khata|card|sim|number|wallet)\b[^.!?\n]{0,20}?\b(?:band|block|suspend|freeze)\b[^.!?\n]{0,10}?\b(?:ho jayega|ho jaega|kar diya jayega|kar diya jaega|hoga)\b",
        r"(?:केवाईसी|KYC|खाता|अकाउंट|सिम)[^।.!?\n]{0,40}?(?:बंद|ब्लॉक|निलंबित)")},
    {"id": "bill_threat", "weight": 50, "theme": True,
     "guard": lambda t, s, e: not re.search(r"maintenance|scheduled|outage|shutdown|planned", _around(t, s, e, 60, 60)),
     "re": _r(r"\b(?:electricity|bijli|light|power|gas)\b[^.!?\n]{0,60}?\b(?:disconnect(?:ed|ion)?|cut|kat|kaat|band)\b",
              r"बिजली[^।\n]{0,40}?(?:काट|कट|बंद)")},
    {"id": "prize", "weight": 50, "theme": True, "re": _r(
        r"\b(?:you have won|you've won|you won(?!['’])|winner of|lottery|kbc|lucky draw|jackpot|prize money|inaam)\b",
        r"\bcongratulations\b[^.!?\n]{0,40}?\b(?:won|winner|selected|prize|lottery|gift)\b",
        r"\b(?:free money|free cash|easy money|money for free|free ka paisa|paisa free|free paisa)\b", r"इनाम|लॉटरी|मुफ़्त पैसे|मुफ्त पैसे|मुफ़्त पैसा|मुफ्त पैसा")},
    {"id": "refund_bait", "weight": 30, "re": _r(
        r"\b(?:refund|cashback|reward points?|bonus|income tax refund)\b[^\n]{0,60}?\b(?:click|claim|redeem|link)\b")},
    {"id": "fee_first", "weight": 45, "re": _r(
        r"\b(?:pay|deposit|transfer|send|jama karo|jama kare|bhejo)\b[^.!?\n]{0,40}?\b(?:fee|fees|charge|charges|deposit|tax|gst|amount)\b[^.!?\n]{0,40}?\b(?:to|for|before|tabhi)\b[^.!?\n]{0,20}?\b(?:get|receive|release|claim|unlock|activate|process|withdraw|milega|milenge)\b",
        r"\b(?:registration|processing|release|clearance|verification|security|file|insurance|courier) (?:fee|fees|charge|charges|amount|deposit)\b",
        r"\b(?:verification|fee|charge|charges|processing|file|registration|release|clearance)\b[^.!?\n]{0,30}?\d[\d,]*\s*(?:rupaye|rupees|rupiya|rs)?\s*(?:bhejo|bhej do|bhejiye|jama karo|jama kare|pay karo|transfer karo)\b",
        r"(?:फीस|शुल्क)[^।\n]{0,25}?(?:जमा|भरें|भेजें)")},
    {"id": "instant_loan", "weight": 20, "re": _r(
        r"\bloan\b[^.!?\n]{0,40}?\b(?:approved|sanctioned|pre-approved)\b[^.!?\n]{0,20}?\b(?:instantly|instant|today|now)\b")},
    {"id": "job_offer", "weight": 55, "theme": True, "re": _r(
        r"\b(?:part[- ]time (?:job|work)|work from home|ghar baithe|online job|daily (?:income|earning)|like (?:youtube )?videos|rate (?:hotels|products|movies)|prepaid task|telegram task|task based)\b",
        r"\bearn\b[^.!?\n]{0,30}?\b(?:daily|per day|a day|every day|weekly|per week|from home)\b")},
    {"id": "investment", "weight": 55, "theme": True, "re": _r(
        r"\b(?:guaranteed (?:returns?|profit|income)|double your money|paisa double|\d+ ?% (?:daily|weekly|monthly|per day) (?:returns?|profit)|stock (?:tips|market) (?:group|class|vip)|ipo allotment|crypto (?:trading|profit|investment))\b")},
    {"id": "new_number", "weight": 45, "re": _r(
        r"\b(?:this is my new number|my new number|(?:my|mera) (?:old )?(?:phone|mobile) (?:is )?(?:broke|broken|lost|not working|kharab)|mera naya number|naya number hai)\b")},
    {"id": "mobile_helpline", "weight": 25, "re": _r(
        r"\b(?:call|contact|whatsapp|customer care|helpline|support|officer|executive)\b[^0-9\n]{0,25}?(?:\+?91[\s-]?)?[6-9]\d{9}\b")},
    {"id": "chat_handle", "weight": 15, "re": _r(
        r"\b(?:telegram|whatsapp)\b[^.!?\n]{0,20}?@\w{3,}", r"\b(?:join|contact)\b[^.!?\n]{0,20}?\btelegram\b")},
    {"id": "secrecy", "weight": 20, "guard": _not_near_secret, "re": _r(
        r"\b(?:don'?t|do not|dont) (?:tell|inform) (?:anyone|anybody|your family|family|the bank|police)\b",
        r"\bkeep (?:this|it) (?:secret|confidential)\b", r"\bkisi ko (?:mat|na) bata\w*")},
    {"id": "urgency", "weight": 15, "re": _r(
        r"\b(?:within (?:24|48|2|12|1) ?(?:hours?|hrs?)|immediately|urgent(?:ly)?|today itself|last (?:chance|warning|reminder)|tonight|turant|abhi ke abhi|jaldi karo|warna|otherwise your)\b",
        r"तुरंत|आज ही|वरना")},
]

OFFICIAL = [
    "gov.in", "nic.in", "bank.in", "sbi", "onlinesbi.sbi", "sbi.co.in", "hdfcbank.com", "icicibank.com", "axisbank.com",
    "kotak.com", "pnbindia.in", "bankofbaroda.in", "canarabank.com", "unionbankofindia.co.in", "idfcfirstbank.com",
    "yesbank.in", "indusind.com", "paytm.com", "phonepe.com", "pay.google.com", "npci.org.in", "bhimupi.org.in",
    "rbi.org.in", "irctc.co.in", "amazon.in", "amazon.com", "flipkart.com", "airtel.in", "jio.com", "bescom.co.in",
    "mahadiscom.in", "tatapower.com", "bsesdelhi.com", "indiapost.gov.in",
]
BRANDS = re.compile(r"(?:sbi|hdfc|icici|axis|kotak|pnb|bankofbaroda|canara|paytm|phonepe|gpay|googlepay|npci|bhim|uidai|aadhaa?r|incometax|epfo|rbi|irctc|amazon|flipkart|airtel|jio|bescom|mahadiscom|msedcl|tneb|bses|tatapower|indiapost|india-post|cybercrime|customs)")
SHORTENERS = {"bit.ly", "tinyurl.com", "goo.gl", "t.ly", "is.gd", "cutt.ly", "rb.gy", "shorturl.at", "tiny.cc",
              "ow.ly", "s.id", "v.gd", "rebrand.ly", "t.co", "shorte.st", "bitly.com"}
RISKY_TLD = re.compile(r"\.(?:xyz|top|club|online|site|icu|buzz|live|vip|shop|tk|ml|ga|cf|gq|click|link|rest|cam|work|support|info|cyou|sbs|lol)$")
URL_RE = re.compile(r"(?<![@\w.-])(?:https?://[^\s<>\"'()]+|www\.[^\s<>\"'()]+|(?:[a-z0-9-]+\.)+(?:com|in|net|org|xyz|top|club|online|site|info|icu|buzz|live|link|vip|shop|co|me|app|io|ly|gl|gd|cc|tk|ml|ga|cf|gq|click|sbi|cyou|sbs|lol|example)(?:/[^\s<>\"'()]*)?)", I)
# Network-only additions (not in the browser engine): credentials in the URL and non-ASCII hosts.
LINK_WEIGHT = {"lookalike": 50, "ip": 40, "punycode": 40, "apk": 60, "shortener": 25, "risky_tld": 25,
               "plain_http": 10, "userinfo": 45, "non_ascii": 40}
AWARENESS = re.compile(r"\b(?:beware|be aware|be careful|fraudsters?|scammers?|never asks?|will never|do not fall|don'?t fall|stay safe|stay alert|fraud alert|safety tip)\b|सावधान|सतर्क|धोखाधड़ी से बचें|कभी नहीं मांगता", I)
PHONE_RE = re.compile(r"(?<![\d+])(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)")
UPI_RE = re.compile(r"(?<![\w.@-])[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,64}(?![\w@])")

LABELS: dict[str, tuple[str, str]] = {
    "ask_secret": ("Asks for an OTP, PIN or password", "OTP, PIN या पासवर्ड माँगता है"),
    "pin_to_receive": ("Says you must enter a PIN to receive money", "पैसे पाने के लिए PIN डालने को कहता है"),
    "collect_request": ("Asks you to approve a payment request", "भुगतान अनुरोध स्वीकार करने को कहता है"),
    "mistake_return": ("Claims money was sent to you by mistake", "कहता है कि पैसे गलती से भेजे गए"),
    "remote_app": ("Asks for screen sharing or a remote-access app", "स्क्रीन शेयर या रिमोट ऐप माँगता है"),
    "install_app": ("Asks you to install an app or file", "ऐप या फ़ाइल इंस्टॉल करने को कहता है"),
    "police_threat": ("Police, CBI or 'digital arrest' threat", "पुलिस, CBI या 'डिजिटल अरेस्ट' की धमकी"),
    "recovery_offer": ("Offers to recover lost money", "खोए पैसे वापस दिलाने का दावा"),
    "account_threat": ("Threatens to block your account or KYC", "खाता या KYC बंद करने की धमकी"),
    "bill_threat": ("Threatens to cut electricity or a service", "बिजली या सेवा काटने की धमकी"),
    "prize": ("Claims you won a prize or lottery, or offers free money", "इनाम, लॉटरी या मुफ़्त पैसे का दावा"),
    "refund_bait": ("Refund or cashback bait with a link", "रिफंड या कैशबैक का लालच"),
    "fee_first": ("Asks for a fee before you get money", "पैसे पाने से पहले फीस माँगता है"),
    "instant_loan": ("Instant loan approval", "तुरंत लोन मंज़ूरी"),
    "job_offer": ("Easy online job or task offer", "आसान ऑनलाइन नौकरी या टास्क"),
    "investment": ("Promises guaranteed or very high returns", "पक्के या बहुत ऊँचे मुनाफ़े का वादा"),
    "new_number": ("Says it is a relative's new number", "रिश्तेदार का नया नंबर होने का दावा"),
    "mobile_helpline": ("Gives a personal mobile as a helpline", "हेल्पलाइन के रूप में निजी मोबाइल नंबर"),
    "chat_handle": ("Moves the conversation to Telegram or WhatsApp", "बातचीत Telegram या WhatsApp पर ले जाता है"),
    "secrecy": ("Tells you to keep it secret", "बात छिपाने को कहता है"),
    "urgency": ("Creates urgency", "जल्दबाज़ी का दबाव"),
    "link_lookalike": ("Link imitates a bank or brand", "लिंक किसी बैंक या ब्रांड की नकल करता है"),
    "link_ip": ("Link uses a bare IP address", "लिंक में सीधा IP पता है"),
    "link_punycode": ("Link uses look-alike characters (punycode)", "लिंक में मिलते-जुलते अक्षर (punycode)"),
    "link_non_ascii": ("Link host contains non-Latin look-alike characters", "लिंक के होस्ट में मिलते-जुलते गैर-लैटिन अक्षर"),
    "link_apk": ("Link downloads an Android app (.apk)", "लिंक Android ऐप (.apk) डाउनलोड करता है"),
    "link_shortener": ("Link is shortened and hides its destination", "छोटा किया गया लिंक असली पता छिपाता है"),
    "link_risky_tld": ("Link uses a domain ending often seen in scams", "लिंक का डोमेन अंत अक्सर धोखाधड़ी में दिखता है"),
    "link_plain_http": ("Link is not encrypted (http)", "लिंक एन्क्रिप्टेड नहीं है (http)"),
    "link_userinfo": ("Link hides its real host behind an '@'", "लिंक '@' के पीछे असली होस्ट छिपाता है"),
    "network_suspicious": ("Reported to the W.A.P.A.S. Network by several accounts", "W.A.P.A.S. नेटवर्क पर कई खातों ने रिपोर्ट किया"),
    "network_high_risk": ("Marked high risk by the W.A.P.A.S. Network", "W.A.P.A.S. नेटवर्क पर उच्च जोखिम"),
    "network_verified_malicious": ("On the verified malicious list", "सत्यापित धोखाधड़ी सूची में"),
}
CRITICAL_LINKS = {"apk"}

ADVICE = {
    "base": ("Do not share OTPs, UPI PINs, card details or passwords with anyone.",
             "OTP, UPI PIN, कार्ड विवरण या पासवर्ड किसी के साथ साझा न करें।"),
    "link": ("Do not open the link. Type your bank's official address yourself.",
             "लिंक न खोलें। अपने बैंक का आधिकारिक पता खुद टाइप करें।"),
    "remote": ("Do not install apps or share your screen at a caller's request.",
               "किसी कॉलर के कहने पर ऐप इंस्टॉल न करें या स्क्रीन शेयर न करें।"),
    "police": ("Police and CBI do not arrest people over video calls. Hang up.",
               "पुलिस और CBI वीडियो कॉल पर गिरफ्तार नहीं करते। कॉल काट दें।"),
    "money_gone": ("If money has already left your account, call 1930 or report at cybercrime.gov.in and call your bank.",
                   "अगर पैसे कट चुके हैं, तो 1930 पर कॉल करें या cybercrime.gov.in पर रिपोर्ट करें और अपने बैंक को कॉल करें।"),
    "none": ("No warning signs were found, but this check can miss scams. Verify through official channels.",
             "कोई चेतावनी संकेत नहीं मिला, पर यह जाँच धोखाधड़ी चूक सकती है। आधिकारिक माध्यम से पुष्टि करें।"),
}

OTP_RUN = re.compile(r"(?<![\d+])\d{4,8}(?!\d)")


def redact(text: str) -> str:
    """Mask 4–8 digit runs (OTP-shaped). Longer runs such as phone numbers are kept."""
    return OTP_RUN.sub(lambda m: "*" * len(m.group(0)), text)


# ── normalisation ─────────────────────────────────────────────────────────────

def _idna_host(host: str) -> str | None:
    host = host.strip().strip(".").lower()
    if not host or len(host) > 253:
        return None
    try:
        ascii_host = host.encode("idna").decode("ascii")
    except UnicodeError:
        try:
            ascii_host = ".".join("xn--" + p.encode("punycode").decode("ascii")
                                  if any(ord(c) > 127 for c in p) else p for p in host.split("."))
        except UnicodeError:
            return None
    if not re.fullmatch(r"[a-z0-9.\-]+", ascii_host) and not _is_ip(ascii_host):
        return None
    return ascii_host


def _is_ip(host: str) -> bool:
    try:
        ipaddress.ip_address(host.strip("[]"))
        return True
    except ValueError:
        return False


def normalize(kind: str, value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    value = value.strip()
    if not value or len(value) > 2048:
        return None
    if kind == "phone":
        digits = re.sub(r"[\s\-().]", "", value)
        if digits.startswith("00"):
            digits = "+" + digits[2:]
        if re.fullmatch(r"0[6-9]\d{9}", digits):
            digits = "+91" + digits[1:]
        elif re.fullmatch(r"[6-9]\d{9}", digits):
            digits = "+91" + digits
        elif re.fullmatch(r"91[6-9]\d{9}", digits):
            digits = "+" + digits
        if not re.fullmatch(r"\+\d{8,15}", digits):
            return None
        return digits
    if kind == "url":
        raw = value if re.match(r"^[a-z][a-z0-9+.\-]*://", value, I) else "http://" + value
        try:
            parts = urlsplit(raw)
            port = parts.port
        except ValueError:
            return None
        if parts.scheme.lower() not in ("http", "https") or not parts.hostname:
            return None
        host = _idna_host(parts.hostname)
        if not host:
            return None
        scheme = parts.scheme.lower()
        netloc = host
        if port and not ((scheme == "http" and port == 80) or (scheme == "https" and port == 443)):
            netloc = f"{host}:{port}"
        path = parts.path or ""
        if path.endswith("/"):
            path = path.rstrip("/")
        return urlunsplit((scheme, netloc, path, "", ""))
    if kind == "domain":
        host = value
        if "://" in host or "/" in host:
            url = normalize("url", host)
            if not url:
                return None
            host = urlsplit(url).hostname or ""
        host = _idna_host(host.split(":")[0])
        if not host or "." not in host and not _is_ip(host):
            return None
        return host[4:] if host.startswith("www.") else host
    if kind == "upi":
        v = value.lower()
        return v if re.fullmatch(r"[a-z0-9.\-_]{2,256}@[a-z][a-z0-9.\-]{1,64}", v) else None
    if kind in ("message_pattern", "organization"):
        v = re.sub(r"\s+", " ", value.lower()).strip()
        return v[:200] if len(v) >= 3 else None
    return None


def domain_of(url: str) -> str | None:
    return normalize("domain", url)


def official_host(host: str) -> bool:
    return any(host == d or host.endswith("." + d) for d in OFFICIAL)


def link_issues(raw: str) -> dict:
    url = re.sub(r"[.,;:!?)]+$", "", raw)
    with_scheme = url if re.match(r"^https?://", url, I) else "http://" + url
    host, path, userinfo = "", "", False
    try:
        parts = urlsplit(with_scheme)
        host = (parts.hostname or "").lower()
        path = parts.path.lower()
        userinfo = "@" in (parts.netloc or "")
    except ValueError:
        host = url.lower()
    issues: list[str] = []
    non_ascii = any(ord(c) > 127 for c in host)
    ascii_host = _idna_host(host) or host
    official = official_host(ascii_host)
    if re.fullmatch(r"\d{1,3}(?:\.\d{1,3}){3}", ascii_host):
        issues.append("ip")
    if any(p.startswith("xn--") for p in ascii_host.split(".")):
        issues.append("punycode")
    if non_ascii:
        issues.append("non_ascii")
    if ascii_host in SHORTENERS:
        issues.append("shortener")
    if not official and RISKY_TLD.search(ascii_host):
        issues.append("risky_tld")
    if not official and BRANDS.search(ascii_host.replace(".", "-")):
        issues.append("lookalike")
    if path.endswith(".apk"):
        issues.append("apk")
    if userinfo:
        issues.append("userinfo")
    if not official and re.match(r"^http://", url, I) and not issues:
        issues.append("plain_http")
    return {"url": url, "host": ascii_host, "issues": issues}


def check_message(text: str) -> dict:
    """Port of checkMessage(); returns score, rules, hits (spans) and links."""
    text = str(text or "")[:4000]
    warning = bool(AWARENESS.search(text))
    found: list[dict] = []
    weights: dict[str, int] = {}
    critical: set[str] = set()
    for rule in RULES:
        if warning and rule.get("theme"):
            continue
        for rx in rule["re"]:
            for m in rx.finditer(text):
                s, e = m.start(), m.end()
                if e == s:
                    continue
                guard = rule.get("guard")
                if guard and not guard(text, s, e):
                    continue
                found.append({"rule": rule["id"], "weight": rule["weight"], "start": s, "end": e, "text": m.group(0)})
                weights[rule["id"]] = rule["weight"]
                if rule.get("critical"):
                    critical.add(rule["id"])
    links = []
    for m in URL_RE.finditer(text):
        link = link_issues(m.group(0))
        links.append(link)
        for issue in link["issues"]:
            rid = f"link_{issue}"
            found.append({"rule": rid, "weight": LINK_WEIGHT[issue], "start": m.start(),
                          "end": m.start() + len(link["url"]), "text": link["url"]})
            weights[rid] = LINK_WEIGHT[issue]
            if issue in CRITICAL_LINKS:
                critical.add(rid)
    rules = sorted(weights, key=lambda r: (-weights[r], r))
    score = min(100, sum(weights.values()))
    hits: list[dict] = []
    for h in sorted(found, key=lambda h: (-h["weight"], h["start"])):
        if not any(h["start"] < k["end"] and k["start"] < h["end"] for k in hits):
            hits.append(h)
    hits.sort(key=lambda h: h["start"])
    return {"score": score, "rules": rules, "weights": weights, "critical": sorted(critical), "hits": hits, "links": links,
            "warning": warning}


def level_for(score: int) -> str:
    if score <= 0:
        return "none_found"
    if score < 30:
        return "low"
    if score < 60:
        return "medium"
    return "high"


def _signal(rule_id: str, weight: int, excerpt: str | None) -> dict:
    en, hi = LABELS.get(rule_id, (rule_id, rule_id))
    out = {"id": rule_id, "label": en, "label_hi": hi, "weight": weight}
    if excerpt is not None:
        out["excerpt"] = redact(excerpt)[:200]
    return out


def _advice(rule_ids: list[str]) -> tuple[list[str], list[str]]:
    keys = ["base"]
    if any(r.startswith("link_") or r.startswith("network_") for r in rule_ids):
        keys.append("link")
    if {"remote_app", "install_app", "link_apk"} & set(rule_ids):
        keys.append("remote")
    if "police_threat" in rule_ids:
        keys.append("police")
    if not rule_ids:
        keys = ["none", "base"]
    keys.append("money_gone")
    return [ADVICE[k][0] for k in keys], [ADVICE[k][1] for k in keys]


def extract_indicators(text: str, links: list[dict]) -> list[dict]:
    out: list[dict] = []
    seen: set[tuple[str, str]] = set()

    def add(kind: str, raw: str) -> None:
        value = normalize(kind, raw)
        if value and (kind, value) not in seen:
            seen.add((kind, value))
            out.append({"type": kind, "value": value})
    for link in links:
        add("url", link["url"])
        add("domain", link["url"])
    for m in PHONE_RE.finditer(text):
        add("phone", m.group(0))
    for m in UPI_RE.finditer(text):
        candidate = m.group(0)
        # an e-mail address has a dot-separated domain with a TLD; UPI handles normally do not
        if re.search(r"@[a-z0-9\-]+\.[a-z]{2,}$", candidate, I):
            continue
        add("upi", candidate)
    return out[:20]


def assemble(score_rules: dict[str, int], signals: list[dict], critical: bool, indicators: list[dict]) -> dict:
    """Combine rule signals with network statuses (already attached to indicators)."""
    statuses = {i.get("status") for i in indicators}
    for st, rid, w in (("verified_malicious", "network_verified_malicious", 60),
                       ("high_risk", "network_high_risk", 60), ("suspicious", "network_suspicious", 30)):
        if st in statuses and rid not in score_rules:
            score_rules[rid] = w
            signals.append(_signal(rid, w, None))
            break
    score = min(100, sum(score_rules.values()))
    level = level_for(score)
    if critical or statuses & {"high_risk", "verified_malicious"}:
        level = "high"
    elif "suspicious" in statuses and level in ("none_found", "low"):
        level = "medium"
    advice, advice_hi = _advice(list(score_rules))
    return {"engine": ENGINE, "engine_version": ENGINE_VERSION, "risk": {"level": level, "score": score},
            "signals": signals, "indicators": indicators, "advice": advice, "advice_hi": advice_hi,
            "disclaimer": DISCLAIMER, "disclaimer_hi": DISCLAIMER_HI}


def analyze_message(text: str) -> tuple[dict[str, int], list[dict], bool, list[dict]]:
    result = check_message(text)
    weights: dict[str, int] = {}
    signals: list[dict] = []
    for h in result["hits"]:
        if h["rule"] in weights:
            continue
        weights[h["rule"]] = h["weight"]
        signals.append(_signal(h["rule"], h["weight"], h["text"]))
    # rules whose hits were all shadowed by stronger overlapping spans still count
    for rid in result["rules"]:
        if rid not in weights:
            weights[rid] = result["weights"][rid]
            signals.append(_signal(rid, weights[rid], None))
    return weights, signals, bool(result["critical"]), extract_indicators(text[:MAX_TEXT], result["links"])


def analyze_url(url: str) -> tuple[dict[str, int], list[dict], bool, list[dict]] | None:
    norm = normalize("url", url)
    if not norm:
        return None
    link = link_issues(url.strip())
    weights: dict[str, int] = {}
    signals: list[dict] = []
    for issue in link["issues"]:
        rid = f"link_{issue}"
        weights[rid] = LINK_WEIGHT[issue]
        signals.append(_signal(rid, LINK_WEIGHT[issue], norm))
    indicators = [{"type": "url", "value": norm}]
    dom = domain_of(norm)
    if dom:
        indicators.append({"type": "domain", "value": dom})
    return weights, signals, bool(set(link["issues"]) & CRITICAL_LINKS), indicators
