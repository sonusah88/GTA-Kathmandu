#!/usr/bin/env python3
"""Generate spoken Nepali road-rage, accident, police, and street-vendor MP3 voice clips via edge-tts."""

import asyncio
import json
import os
from pathlib import Path
import edge_tts

OUT_DIR = Path("/mnt/F22E7F652E7F21B1/gta2/web_twin/public/audio/voices/nepali_barks")
OUT_DIR.mkdir(parents=True, exist_ok=True)

CLIPS = [
    # Category A: Heavy Car/Bike Crash & Rear-Ending
    {"id": "A01", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-SagarNeural", "rate": "+14%", "pitch": "+2Hz",
     "text": "ओए मुजी, आँखा छैन तेरो?!", "roman": "Oye muji, aankha chhaina tero?!"},
    {"id": "A02", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-SagarNeural", "rate": "+16%", "pitch": "-3Hz",
     "text": "चिक्ने, हेरेर चला न गाड़ी!", "roman": "Chikne, herera chala na gaadi!"},
    {"id": "A03", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-HemkalaNeural", "rate": "+15%", "pitch": "+6Hz",
     "text": "के गरेको साला, मार्न लागिस?!", "roman": "K gareko sala, marna lagis?!"},
    {"id": "A04", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-SagarNeural", "rate": "+18%", "pitch": "+0Hz",
     "text": "माचिक्ने, ब्रेक हान्न आउँदैन?!", "roman": "Machikne, brake hanna aaudaina?!"},
    {"id": "A05", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-SagarNeural", "rate": "+12%", "pitch": "-4Hz",
     "text": "बाउको बाटो हो र मुजी?!", "roman": "Bau ko bato ho ra muji?!"},
    {"id": "A06", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-SagarNeural", "rate": "+16%", "pitch": "+4Hz",
     "text": "ओए रन्डीको छोरा, गाड़ी ठोकिस!", "roman": "Oye randi ko chhora, gaadi thokis!"},
    {"id": "A07", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-HemkalaNeural", "rate": "+14%", "pitch": "+4Hz",
     "text": "अन्धो छस् कि क्या हो खाते?!", "roman": "Andho chhas ki kya ho khate?!"},
    {"id": "A08", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-SagarNeural", "rate": "+15%", "pitch": "-2Hz",
     "text": "ओए लाँडो, साइड लागेर चला न!", "roman": "Oye lado, side lagera chala na!"},
    {"id": "A09", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-SagarNeural", "rate": "+12%", "pitch": "+3Hz",
     "text": "तँ मुजीलाई लाइसेन्स कसले दियो?!", "roman": "Ta mujilai license kasle diyo?!"},
    {"id": "A10", "cat": "crash", "speaker": "Driver", "voice": "ne-NP-HemkalaNeural", "rate": "+13%", "pitch": "+2Hz",
     "text": "साला पागल, गाड़ी बिगार्दिस नि!", "roman": "Sala pagal, gaadi bigardis ni!"},

    # Category B: Pedestrian Bump / Footpath Dodge
    {"id": "B11", "cat": "ped", "speaker": "Pedestrian", "voice": "ne-NP-SagarNeural", "rate": "+20%", "pitch": "+6Hz",
     "text": "ऐया आमा! ओए मुजी मर्न लागिस!", "roman": "Aaiyaa aama! Oye muji marna lagis!"},
    {"id": "B12", "cat": "ped", "speaker": "Pedestrian", "voice": "ne-NP-HemkalaNeural", "rate": "+18%", "pitch": "+7Hz",
     "text": "ओए चिक्ने, फुटपाथमा मान्छे देखिनस्?!", "roman": "Oye chikne, footpath ma manchhe dekhinas?!"},
    {"id": "B13", "cat": "ped", "speaker": "Pedestrian", "voice": "ne-NP-SagarNeural", "rate": "+19%", "pitch": "+4Hz",
     "text": "हैट माचिक्ने, किच्न लागिस नि!", "roman": "Hait machikne, kichna lagis ni!"},
    {"id": "B14", "cat": "ped", "speaker": "Pedestrian", "voice": "ne-NP-HemkalaNeural", "rate": "+16%", "pitch": "+5Hz",
     "text": "ओए खाते, रोक् रोक्! पुलिस बोलाउँछु!", "roman": "Oye khate, rok rok! Police bolauchhu!"},
    {"id": "B15", "cat": "ped", "speaker": "Pedestrian", "voice": "ne-NP-SagarNeural", "rate": "+15%", "pitch": "-5Hz",
     "text": "साला ड्राइभर, आँखा फुट्या छ?!", "roman": "Sala driver, aankha futya chha?!"},
    {"id": "B16", "cat": "ped", "speaker": "Pedestrian", "voice": "ne-NP-HemkalaNeural", "rate": "+14%", "pitch": "+6Hz",
     "text": "ऐया! बाउको राज हो र काठमाडौँमा?!", "roman": "Aaiyaa! Bau ko raj ho ra Kathmandu ma?!"},

    # Category C: Close Near-Miss / Cutting Off / Honking Rage
    {"id": "C17", "cat": "nearmiss", "speaker": "Motorist", "voice": "ne-NP-SagarNeural", "rate": "+12%", "pitch": "+1Hz",
     "text": "ओए साला, बिस्तारै चला न!", "roman": "Oye sala, bistarai chala na!"},
    {"id": "C18", "cat": "nearmiss", "speaker": "Motorist", "voice": "ne-NP-SagarNeural", "rate": "+18%", "pitch": "+5Hz",
     "text": "हैट मुजी, झन्डै ठोकेको!", "roman": "Hait muji, jhandai thokeko!"},
    {"id": "C19", "cat": "nearmiss", "speaker": "Motorist", "voice": "ne-NP-HemkalaNeural", "rate": "+10%", "pitch": "+2Hz",
     "text": "ओए, बायाँ लेनमा चला न खाते!", "roman": "Oye, baaya lane ma chala na khate!"},
    {"id": "C20", "cat": "nearmiss", "speaker": "Motorist", "voice": "ne-NP-SagarNeural", "rate": "+14%", "pitch": "-3Hz",
     "text": "कहाँ हतार भाको साला, मर्नु छ?!", "roman": "Kaha hatar bhako sala, marnu chha?!"},

    # Category D: Traffic Police / Nepal Police Chase Callouts
    {"id": "D21", "cat": "police", "speaker": "Nepal Police", "voice": "ne-NP-SagarNeural", "rate": "+10%", "pitch": "-6Hz",
     "text": "ए ड्राइभर! तुरुन्तै गाड़ी साइड लगाऊ!", "roman": "Ae driver! Turuntai gaadi side lagaau!"},
    {"id": "D22", "cat": "police", "speaker": "Traffic Police", "voice": "ne-NP-SagarNeural", "rate": "+13%", "pitch": "-2Hz",
     "text": "ओए, रातो बत्ती क्रस गर्छस्?! रोक् गाड़ी!", "roman": "Oye, rato batti cross garchhas?! Rok gaadi!"},
    {"id": "D23", "cat": "police", "speaker": "Police Dispatch", "voice": "ne-NP-HemkalaNeural", "rate": "+8%", "pitch": "+0Hz",
     "text": "सबै युनिट ध्यान दिनुहोला, कोटेश्वरमा शंकास्पद गाड़ी भाग्दैछ!", "roman": "Sabai unit dhyan dinuhola, Koteshwor ma shankaaspad gaadi bhagdaichha!"},
    {"id": "D24", "cat": "police", "speaker": "Nepal Police", "voice": "ne-NP-SagarNeural", "rate": "+12%", "pitch": "-5Hz",
     "text": "आत्मसमर्पण गर, गाड़ी बन्द गर!", "roman": "Aatmasamarpan gara, gaadi banda gara!"},

    # Category E: Ambient Khalasi & Street Vendors
    {"id": "E25", "cat": "ambient", "speaker": "Khalasi", "voice": "ne-NP-SagarNeural", "rate": "+15%", "pitch": "+4Hz",
     "text": "रत्नपार्क, रत्नपार्क, बानेश्वर, कोटेश्वर जाउँ है!", "roman": "Ratna Park, Baneshwor, Koteshwor jaun hai!"},
    {"id": "E26", "cat": "ambient", "speaker": "Vendor", "voice": "ne-NP-HemkalaNeural", "rate": "+6%", "pitch": "+3Hz",
     "text": "चिया, ताजा चिया!", "roman": "Chiya, taaja chiya!"},
    {"id": "E27", "cat": "ambient", "speaker": "Vendor", "voice": "ne-NP-SagarNeural", "rate": "+9%", "pitch": "+2Hz",
     "text": "मःमः तातो मःमः!", "roman": "Momo, taato momo!"},
    {"id": "E28", "cat": "ambient", "speaker": "Khalasi", "voice": "ne-NP-SagarNeural", "rate": "+18%", "pitch": "+5Hz",
     "text": "कोटेश्वर, तिनकुने, गौशाला! छिटो आउनुहोस्!", "roman": "Koteshwor, Tinkune, Gaushala! Chhito aaunuhos!"},
]


async def synth_one(item):
    out_path = OUT_DIR / f"{item['id']}.mp3"
    comm = edge_tts.Communicate(
        item["text"],
        item["voice"],
        rate=item["rate"],
        pitch=item["pitch"],
    )
    await comm.save(str(out_path))
    size = out_path.stat().st_size if out_path.exists() else 0
    return {**item, "file": f"./public/audio/voices/nepali_barks/{item['id']}.mp3", "bytes": size}


async def main():
    sem = asyncio.Semaphore(6)

    async def bound_synth(item):
        async with sem:
            return await synth_one(item)

    results = await asyncio.gather(*(bound_synth(c) for c in CLIPS))
    manifest_path = OUT_DIR / "manifest.json"
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    valid = sum(1 for r in results if r["bytes"] > 3000)
    print(f"Generated {len(results)} clips ({valid} > 3KB) -> {manifest_path}")
    for r in results:
        print(f"  {r['id']}: {r['bytes']} bytes ({r['voice']})")


if __name__ == "__main__":
    asyncio.run(main())
