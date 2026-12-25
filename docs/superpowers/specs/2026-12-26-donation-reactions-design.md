# Donation reactions: design

**Goal.** Somebody donates a set amount and the avatar does what a price table says, without the streamer pressing anything.

## Where donations come from
- [EasyDonate API](https://docs.easydonate.app/developer/quickstart), `GET /api/v1/donations`, every 3 seconds (60 questions a minute
  are allowed). **Other ways:** its webhook needs an address reachable from the internet; its own desktop app only serves VTube Studio
  and VRChat; its overlay link is not documented for this. So: asking.
- `desktop/donations.py` asks, not the page. The key (scope `read:donations`) is checked once, then kept with Windows' own encryption
  (DPAPI) in the app's folder. The page can never read it back; it is in no avatar file, library backup or log.
- Each question looks back 30 minutes, by EasyDonate's clock, and leaves out what was seen: a QR code may be made long before it is paid.
  The first answer only marks what is there already. After an outage nothing is lost; what is older than 30 minutes is listed, not played.
- The documentation does not show the answer. Several wrappings and field names are understood; anything else shows the names of the
  fields (never values) in the panel, to be passed on.
- The page fetches news with `donate_poll(session, seq)`, so a reload loses nothing. It keeps queue, last 30 donations and what is worn
  in localStorage. The same donation is never played twice.

## What happens
- A row: amount, in use, live-button ids (`f:hearts`, `a:gWave`, `i:crown`, ...), time, words for the sign, hotkey.
- Between two rows the lower one counts (or only exact amounts). One donation after the other, with a rest between them.
- Moments (expression, gesture, effect, shot) last their time and hold the queue. Worn things (item, outfit, character) last theirs while
  the queue goes on, then everything is as it was: a snapshot of the look for outfits, the library for characters. A worn item that runs
  out while another character is on stage is taken off in the stored one.
- What the user changes themself stays; a donation never undoes it.
- Off at first: price table, name, amount and message on stream. EasyDonate's own alert already shows the last three.

## Not in this step
Other donation services, free triggers from chat, goals and leaderboards (EasyDonate has widgets for these).
