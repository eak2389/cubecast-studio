# CubeCast Studio

เปลี่ยนสกิน Minecraft ให้เป็นอวาตาร์ VTuber 3D ที่ขยับตามใบหน้าผ่านเว็บแคม — ไฟล์เดียว เปิดในเบราว์เซอร์ หรือใช้เป็นแอปบน Windows ก็ได้

*Turn a Minecraft skin into a 3D VTuber avatar driven by your webcam. One HTML file; runs in the browser or as a Windows app.*

## ทำอะไรได้บ้าง

- **สกิน** 64×64, 64×32 (แบบเก่า) และ HD 128–2048 · แขนปกติ/เรียว · ชั้นนอกแบบแผ่นแบนหรือวอกเซล 3D
- **ติดตามใบหน้า** ด้วย MediaPipe — หัน เงย ก้ม เอียง กะพริบตา อ้าปาก (ประมวลผลในเครื่อง ไม่ส่งภาพออกไปไหน)
- **ไมโครโฟน** ขยับปากตามเสียง เด้งตอนเริ่มพูด
- **ตา/ปาก** ระบายช่องบนหน้า 8×8 หรือใส่สกินตาหลับ / ปากอ้าแยกได้
- **อารมณ์** แก้มแดง น้ำตา เหงื่อ 💢 ตั้งปุ่มลัดได้
- **หู/หาง** แมว จิ้งจอก หมาป่า กระต่าย หมี พร้อมฟิสิกส์สปริง
- **โมเดล Figura / Blockbench** (`.bbmodel`) — ผูกกลุ่ม Head/Body/Arm/Leg กับการติดตามให้อัตโนมัติ
  - ฟิสิกส์ผม/เปีย/หาง: อ่านสคริปต์ Swinging Physics (`swingBody` / `swingOnHead`) จาก `.lua` ของ Figura ให้แกว่งเหมือนในเกม หรือใช้โหมด “โซ่นุ่ม” ของแอปที่กันทะลุตัว
- **ส่งเข้า OBS** โหมดเวที (ซ่อนเมนู) พื้นหลังสีเขียว/โปร่งใส/รูปภาพ หรือ Browser Source ด้วย `?stage=1`
- **ส่งออก** อิโมตขนาด Twitch, ภาพเต็มตัว, ภาพปก

## ใช้งาน

### แอป Windows
ดาวน์โหลด `CubeCast Studio.exe` จากหน้า [Releases](../../releases) แล้วเปิดได้เลย (ต้องมี Microsoft Edge WebView2 ซึ่งมากับ Windows 10/11 อยู่แล้ว) ทำงานแบบออฟไลน์ได้ การตั้งค่าเก็บไว้ที่ `%APPDATA%\CubeCastStudio`

### เปิดในเบราว์เซอร์
กล้องต้องเปิดผ่าน `http://localhost` หรือ https จึงควรรันเซิร์ฟเวอร์ในเครื่อง:

```powershell
python -m http.server 5173
```

แล้วเปิด <http://localhost:5173> (three.js และ MediaPipe โหลดจาก CDN ต้องต่ออินเทอร์เน็ต)

### เริ่มใช้งานใน 4 ขั้น
1. เลือกไฟล์สกิน PNG (หรือลากมาวาง)
2. แท็บ 📷 กล้อง/ไมค์ → เริ่มกล้อง
3. มองตรงแล้วกด **ปรับศูนย์** (ปุ่ม `C`)
4. เข้าโหมดเวที (ปุ่ม `F`) แล้วจับหน้าต่างด้วย OBS

## สร้างไฟล์ .exe เอง

```powershell
python -m venv C:\cc\v
C:\cc\v\Scripts\pip install pywebview pyinstaller pillow
C:\cc\v\Scripts\python.exe desktop\build.py
```

ได้ไฟล์ที่ `desktop\dist\CubeCast Studio.exe` — สคริปต์จะดาวน์โหลด three.js และโมเดล MediaPipe มาใส่ในแอปให้เอง ให้ venv อยู่ในโฟลเดอร์ที่ path สั้น ๆ (Windows โหลด DLL จากโฟลเดอร์ลึก ๆ ไม่ได้)

## โครงสร้าง

| ไฟล์ | |
|---|---|
| `index.html` | ตัวแอปทั้งหมด (three.js r170 + MediaPipe Tasks Vision 0.10.14) |
| `desktop/main.py` | เปิดแอปในหน้าต่างของตัวเองด้วย pywebview (Edge WebView2) |
| `desktop/build.py` | รวมทุกอย่างเป็น `.exe` ด้วย PyInstaller |

---

Minecraft เป็นเครื่องหมายการค้าของ Mojang / Microsoft · Figura และ Blockbench เป็นโปรเจกต์ของผู้พัฒนาแต่ละราย — โปรเจกต์นี้ไม่ได้เกี่ยวข้องอย่างเป็นทางการ
