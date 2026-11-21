import os
import json
import zlib
import struct
import math

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'test-vault'))
os.makedirs(ROOT, exist_ok=True)

def make_png(path, w, h, rgb_fn):
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            r, g, b = rgb_fn(x, y, w, h)
            raw.extend((int(r) & 0xff, int(g) & 0xff, int(b) & 0xff))
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(bytes(raw), 6)) + chunk(b'IEND', b'')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(png)

def make_gif(path, w, h, frames_pixels, palette_rgb, delay=20):
    header = bytearray(b'GIF89a')
    header += struct.pack('<HH', w, h)
    header += bytes([0xf1, 0, 0])
    pal_bytes = bytearray()
    for col in palette_rgb[:4]:
        pal_bytes.extend(col)
    while len(pal_bytes) < 12:
        pal_bytes.extend((0, 0, 0))
    header += pal_bytes
    header += b'\x21\xff\x0bNETSCAPE2.0\x03\x01\x00\x00\x00'
    out = bytearray(header)
    for pixels in frames_pixels:
        out += struct.pack('<BBBBHBB', 0x21, 0xf9, 4, 0, delay, 0, 0)
        out += struct.pack('<BHHHHB', 0x2c, 0, 0, w, h, 0)
        out.append(2)
        bits = []
        cur_bits = 0
        cur_count = 0
        def write_bits(val, length):
            nonlocal cur_bits, cur_count
            cur_bits |= (val << cur_count)
            cur_count += length
            while cur_count >= 8:
                bits.append(cur_bits & 0xff)
                cur_bits >>= 8
                cur_count -= 8
        write_bits(4, 3)
        for p in pixels:
            write_bits(p & 3, 3)
        write_bits(5, 3)
        if cur_count > 0:
            bits.append(cur_bits & 0xff)
        for i in range(0, len(bits), 254):
            chunk = bits[i:i+254]
            out.append(len(chunk))
            out.extend(chunk)
        out.append(0)
    out.append(0x3b)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        f.write(out)

# 1. Photography (12 items with varied aspect ratios)
photos = [
    ("mountain-sunrise.png", 240, 360, ["landscape", "mountain", "sunrise", "nature"], lambda x, y, w, h: (
        int(240 - y/h * 100 + math.sin(x/20)*15),
        int(120 + x/w * 80),
        int(60 + y/h * 150)
    )),
    ("ocean-waves-sunset.png", 320, 180, ["ocean", "waves", "sunset", "water"], lambda x, y, w, h: (
        int(255 - y/h * 120),
        int(80 + math.sin(x/15 + y/10)*40),
        int(140 + y/h * 100)
    )),
    ("desert-sand-dunes.png", 240, 240, ["desert", "sand", "dunes", "warm"], lambda x, y, w, h: (
        int(230 + math.sin(x/30)*20),
        int(160 + math.sin(x/25 + y/20)*30),
        int(70 + y/h * 50)
    )),
    ("pine-forest-mist.png", 220, 380, ["forest", "mist", "trees", "green"], lambda x, y, w, h: (
        int(40 + y/h * 60),
        int(90 + math.cos(x/15)*30 + y/h*50),
        int(60 + y/h * 70)
    )),
    ("starry-milky-way.png", 240, 320, ["space", "stars", "night", "astronomy"], lambda x, y, w, h: (
        int(255 if (x*37 + y*19)%43 == 0 else 15 + math.sin(x/10)*10 + (x/w)*30),
        int(255 if (x*37 + y*19)%43 == 0 else 20 + math.cos(y/12)*15 + (y/h)*40),
        int(255 if (x*37 + y*19)%43 == 0 else 60 + (x/w)*80)
    )),
    ("macro-dew-drop.png", 260, 260, ["macro", "water", "leaf", "detail"], lambda x, y, w, h: (
        int(50 + x/w * 40),
        int(180 + math.sin(x/12 + y/12)*40),
        int(120 + y/h * 60)
    )),
    ("city-skyline-dusk.png", 340, 160, ["city", "skyline", "architecture", "dusk"], lambda x, y, w, h: (
        int(180 - y/h * 100),
        int(60 + y/h * 40),
        int(140 + y/h * 90)
    )),
    ("autumn-golden-leaves.png", 240, 300, ["autumn", "leaves", "gold", "fall"], lambda x, y, w, h: (
        int(230 + math.sin(x/10)*20),
        int(120 + math.cos(y/15)*40),
        int(30 + x/w * 30)
    )),
    ("arctic-ice-glacier.png", 300, 200, ["arctic", "glacier", "ice", "cold"], lambda x, y, w, h: (
        int(180 + x/w * 50),
        int(220 + math.sin(y/15)*25),
        int(255)
    )),
    ("tropical-coral-lagoon.png", 230, 360, ["tropical", "coral", "lagoon", "beach"], lambda x, y, w, h: (
        int(30 + x/w * 80),
        int(200 + math.sin(x/20)*30),
        int(220 + math.cos(y/20)*30)
    )),
    ("alpine-lake-reflection.png", 250, 250, ["lake", "reflection", "alpine", "calm"], lambda x, y, w, h: (
        int(60 + y/h * 80),
        int(130 + math.sin(x/18)*25),
        int(190 + math.cos(x/25)*30)
    )),
    ("neon-tokyo-street.png", 220, 390, ["street", "tokyo", "night", "neon"], lambda x, y, w, h: (
        int(255 if (x+y)%40 < 6 else 30 + x/w * 60),
        int(40 + y/h * 60),
        int(220 if (x-y)%40 < 6 else 70 + y/h * 80)
    )),
]

# 2. Digital Art (10 items with varied aspect ratios)
digital_art = [
    ("cyberpunk-grid-matrix.png", 250, 250, ["cyberpunk", "grid", "retro", "glow"], lambda x, y, w, h: (
        int(255 if x%24==0 or y%24==0 else 20),
        int(20 + y/h * 40),
        int(180 if x%24==0 or y%24==0 else 60 + y/h * 80)
    )),
    ("holographic-sphere.png", 240, 360, ["hologram", "sphere", "3d", "futuristic"], lambda x, y, w, h: (
        int(128 + 120 * math.sin(math.hypot(x-w/2, y-h/2)/15)),
        int(128 + 120 * math.cos(math.hypot(x-w/2, y-h/2)/18)),
        int(240)
    )),
    ("isometric-cozy-room.png", 300, 200, ["isometric", "cozy", "room", "illustration"], lambda x, y, w, h: (
        int(140 + math.sin((x+y*2)/20)*50),
        int(110 + math.cos((x-y*2)/20)*40),
        int(180 + math.sin(x/30)*40)
    )),
    ("vaporwave-sunset-horizon.png", 340, 170, ["vaporwave", "synthwave", "sunset", "retro"], lambda x, y, w, h: (
        int(255 - y/h * 80),
        int(50 + x/w * 100),
        int(210 - x/w * 80)
    )),
    ("geometric-crystal-prism.png", 230, 340, ["geometric", "crystal", "prism", "gem"], lambda x, y, w, h: (
        int(180 + 70 * math.sin(x/15 + y/15)),
        int(200 + 50 * math.cos(x/20 - y/15)),
        int(255)
    )),
    ("low-poly-mountain-range.png", 320, 180, ["lowpoly", "mountains", "polygon", "minimal"], lambda x, y, w, h: (
        int(90 + (x//20)*12 % 140),
        int(120 + (y//20)*15 % 100),
        int(180 + ((x+y)//20)*10 % 70)
    )),
    ("abstract-liquid-swirl.png", 240, 240, ["abstract", "liquid", "swirl", "fluid"], lambda x, y, w, h: (
        int(128 + 120 * math.sin(x/25 + math.cos(y/25)*3)),
        int(128 + 120 * math.cos(y/25 + math.sin(x/25)*3)),
        int(190 + 60 * math.sin((x+y)/30))
    )),
    ("futuristic-scifi-portal.png", 220, 380, ["scifi", "portal", "space", "energy"], lambda x, y, w, h: (
        int(80 + 150 * math.sin(math.hypot(x-w/2, y-h/2)/8)),
        int(200 + 50 * math.cos(math.hypot(x-w/2, y-h/2)/10)),
        int(255)
    )),
    ("pixel-art-castle.png", 260, 260, ["pixelart", "castle", "retro", "8bit"], lambda x, y, w, h: (
        int(80 + ((x//8)%5)*30),
        int(70 + ((y//8)%6)*25),
        int(120 + (((x+y)//8)%4)*35)
    )),
    ("fractal-mandala-blossom.png", 240, 320, ["fractal", "mandala", "blossom", "sacred"], lambda x, y, w, h: (
        int(128 + 120 * math.sin(math.atan2(y-h/2, x-w/2)*8)),
        int(128 + 120 * math.cos(math.atan2(y-h/2, x-w/2)*8)),
        int(220)
    )),
]

# 3. Graphic Design (8 items with varied aspect ratios)
graphic_design = [
    ("swiss-minimalist-poster.png", 240, 360, ["swiss", "minimalist", "poster", "clean"], lambda x, y, w, h: (
        int(240 if x < w*0.35 or y < h*0.25 else 30),
        int(40 if x < w*0.35 or y < h*0.25 else 30),
        int(40 if x < w*0.35 or y < h*0.25 else 35)
    )),
    ("bauhaus-primary-shapes.png", 250, 250, ["bauhaus", "primary", "shapes", "classic"], lambda x, y, w, h: (
        int(235 if math.hypot(x-w/3, y-h/2) < 45 else (40 if x > w*0.6 else 240)),
        int(40 if math.hypot(x-w/3, y-h/2) < 45 else (100 if x > w*0.6 else 200)),
        int(40 if math.hypot(x-w/3, y-h/2) < 45 else (220 if x > w*0.6 else 50))
    )),
    ("retro-duotone-portrait.png", 240, 320, ["duotone", "retro", "bold", "contrast"], lambda x, y, w, h: (
        int(250 if (x+y*2)%20 < 10 else 40),
        int(80 if (x+y*2)%20 < 10 else 20),
        int(140 if (x+y*2)%20 < 10 else 180)
    )),
    ("brutalist-monochrome-grid.png", 320, 200, ["brutalist", "monochrome", "grid", "typography"], lambda x, y, w, h: (
        int(240 if (x//30 + y//30)%2 == 0 else 20),
        int(240 if (x//30 + y//30)%2 == 0 else 20),
        int(240 if (x//30 + y//30)%2 == 0 else 20)
    )),
    ("modern-monogram-logo.png", 240, 240, ["logo", "monogram", "brand", "vector"], lambda x, y, w, h: (
        int(30 + x/w * 40),
        int(40 + y/h * 50),
        int(180 + x/w * 60)
    )),
    ("pastel-gradient-mesh.png", 220, 380, ["gradient", "pastel", "mesh", "soft"], lambda x, y, w, h: (
        int(255 - y/h * 50),
        int(180 + x/w * 60),
        int(210 + y/h * 40)
    )),
    ("dark-mode-ui-dashboard.png", 340, 180, ["ui", "dashboard", "darkmode", "interface"], lambda x, y, w, h: (
        int(25 if y > 30 and x > 30 else 50),
        int(28 if y > 30 and x > 30 else 55),
        int(36 if y > 30 and x > 30 else 70)
    )),
    ("cosmic-badge-emblem.png", 250, 250, ["badge", "emblem", "cosmic", "symbol"], lambda x, y, w, h: (
        int(200 + 50 * math.cos(x/15)),
        int(120 + 80 * math.sin(y/15)),
        int(240)
    )),
]

# 4. Animations (10 GIF items with varied aspect ratios)
animations = [
    ("pulse-loading-ring.gif", 48, 48, ["animation", "loading", "pulse", "ring"], [(15, 15, 25), (255, 255, 255), (255, 80, 80), (80, 160, 255)], 6),
    ("bouncing-pixel-cube.gif", 40, 60, ["animation", "cube", "bounce", "pixel"], [(20, 20, 30), (255, 200, 50), (255, 100, 100), (50, 180, 255)], 6),
    ("rainbow-radar-sweep.gif", 52, 52, ["animation", "radar", "sweep", "glow"], [(10, 20, 30), (0, 255, 180), (255, 255, 100), (255, 80, 120)], 6),
    ("hypnotic-spiral-wave.gif", 40, 64, ["animation", "spiral", "hypnotic", "wave"], [(25, 10, 35), (220, 120, 255), (100, 220, 255), (255, 255, 255)], 6),
    ("heartbeat-ekg-flash.gif", 64, 36, ["animation", "heartbeat", "ekg", "vital"], [(20, 10, 10), (255, 50, 80), (255, 180, 180), (100, 20, 30)], 6),
    ("matrix-falling-code.gif", 36, 68, ["animation", "matrix", "code", "green"], [(5, 15, 5), (0, 255, 70), (180, 255, 180), (0, 120, 30)], 6),
    ("orbiting-satellites.gif", 48, 48, ["animation", "orbit", "space", "satellite"], [(10, 15, 30), (255, 255, 255), (100, 200, 255), (255, 180, 50)], 6),
    ("color-ripple-splash.gif", 64, 40, ["animation", "ripple", "splash", "water"], [(10, 30, 45), (80, 220, 255), (200, 250, 255), (30, 120, 180)], 6),
    ("audio-visualizer-bars.gif", 60, 36, ["animation", "audio", "music", "visualizer"], [(15, 15, 20), (255, 60, 120), (255, 220, 50), (60, 180, 255)], 6),
    ("spinning-starburst.gif", 42, 62, ["animation", "starburst", "spin", "burst"], [(20, 10, 30), (255, 215, 0), (255, 120, 200), (255, 255, 255)], 6),
]

# 5. Video Clips metadata (10 items)
videos = [
    ("swirling-galaxy-vortex.mp4", ["video", "galaxy", "vortex", "space"]),
    ("kinetic-particle-cloud.mp4", ["video", "particles", "kinetic", "motion"]),
    ("neon-tunnel-flythrough.mp4", ["video", "tunnel", "neon", "speed"]),
    ("dynamic-color-flow.mp4", ["video", "color", "flow", "liquid"]),
    ("spinning-3d-wireframe.mp4", ["video", "wireframe", "3d", "geometry"]),
    ("liquid-wave-simulation.mp4", ["video", "liquid", "wave", "fluid"]),
    ("solar-flare-burst.mp4", ["video", "solar", "flare", "energy"]),
    ("clockwork-gear-motion.mp4", ["video", "clockwork", "gears", "mechanical"]),
    ("digital-matrix-flow.mp4", ["video", "matrix", "digital", "cyberspace"]),
    ("aurora-borealis-wave.mp4", ["video", "aurora", "borealis", "northern-lights"]),
]

# Write Photos
for name, w, h, tags, fn in photos:
    make_png(os.path.join(ROOT, "Photography", name), w, h, fn)

# Write Digital Art
for name, w, h, tags, fn in digital_art:
    make_png(os.path.join(ROOT, "Digital Art", name), w, h, fn)

# Write Graphic Design
for name, w, h, tags, fn in graphic_design:
    make_png(os.path.join(ROOT, "Graphic Design", name), w, h, fn)

# Write Animations (GIFs)
for name, gw, gh, tags, pal, frames in animations:
    frames_pixels = []
    for f in range(frames):
        px = []
        phase = f / frames
        for y in range(gh):
            for x in range(gw):
                dx = x - gw / 2
                dy = y - gh / 2
                dist = math.hypot(dx, dy)
                angle = math.atan2(dy, dx)
                val = int((dist * 0.4 - phase * 6 + angle * 1.5)) % 4
                px.append(val)
        frames_pixels.append(px)
    make_gif(os.path.join(ROOT, "Animations", name), gw, gh, frames_pixels, pal)

# Generate vaultx.json metadata
items = []
all_keywords = set()

for name, w, h, tags, _ in photos:
    items.append({"parent": "Photography", "file": name, "keywords": tags})
    all_keywords.update(tags)

for name, w, h, tags, _ in digital_art:
    items.append({"parent": "Digital Art", "file": name, "keywords": tags})
    all_keywords.update(tags)

for name, w, h, tags, _ in graphic_design:
    items.append({"parent": "Graphic Design", "file": name, "keywords": tags})
    all_keywords.update(tags)

for name, gw, gh, tags, _, _ in animations:
    items.append({"parent": "Animations", "file": name, "keywords": tags})
    all_keywords.update(tags)

for name, tags in videos:
    items.append({"parent": "Video Clips", "file": name, "keywords": tags})
    all_keywords.update(tags)

metadata = {
    "format": "vaultx",
    "version": 1,
    "vaultId": "00000000-0000-0000-0000-000000000001",
    "keywords": sorted(list(all_keywords)),
    "items": items
}

with open(os.path.join(ROOT, "vaultx.json"), "w", encoding="utf-8") as f:
    json.dump(metadata, f, indent=2)

print(f"Generated {len(items)} items in metadata with {len(all_keywords)} keywords")
