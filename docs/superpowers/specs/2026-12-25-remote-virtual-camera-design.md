# Remote control and virtual camera (roadmap items 8 and 9)

Built in one go on 2026-12-25. The details are the builder's calls. Both work only in
the Windows app, and both are off until switched on.

## 8. Remote control (Hotkeys tab)
- **Phone:** a QR code opens a page with big buttons for expressions, reactions, gestures, views, items, outfits and
  effects; what is on lights up. Expressions set to Hold stay on while the finger is down.
- **Stream Deck:** every button also has an address for Stream Deck's Website action (GET request in the background).
- Two steps: on this computer only (enough for a Stream Deck), or for phones on the same network too.
- Safety: nothing listens until it is switched on. Every request needs a 60-bit key. In the QR code it sits after the
  `#`, so it is never sent or logged as part of an address. 20 wrong keys within a minute lock the door for a minute. The
  page can only press the buttons the studio offers; nothing else is reachable, no files, no settings. "New code" throws all
  old links out. The key stays out of avatar files.
- Plain HTTP: anyone who can listen in on the same Wi-Fi could read the key. The panel says to use it at home only.

## 9. Virtual camera (Scene/OBS tab)
- Pictures go straight to the camera driver that OBS installs ("OBS Virtual Camera"). OBS has to be installed, not open.
  An own driver would need a signed, registered system component, and most streamers have OBS already.
- 1280x720 or 1920x1080, 30 a second. The background is the one of the stage; a transparent stage gets its background
  colour, as cameras have no transparency.
- The graphics card turns the picture into the format the driver wants (NV12, BT.709, as OBS does); the app passes it on.
- When the page falls behind, the last picture is repeated, so the other app never shows OBS's placeholder.
- Says so when OBS isn't installed or its own virtual camera is running. Never starts by itself.

## Approaches
- Remote: A, picked: a small server inside the app. B: a cloud service; needs accounts and sends commands over the internet.
- Camera: A, picked: write into OBS's driver ourselves (its memory layout is public). B: the pyvirtualcam package; same
  driver, but GPL, which would bind the whole app. C: an own driver; see above.

## Review Focus
- Port already in use; server switched off while a phone is connected.
- A page on another website must not be able to press buttons.
- Names with quotes, HTML or emoji on the phone page.
- Another program still holds the old camera memory after a stop.
- Window covered or minimised while the camera is in use.
