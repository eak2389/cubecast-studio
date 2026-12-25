# Body leans with you (roadmap item 3.1)

Approved on 2026-12-25, from a picture of three approaches.

## Why
The avatar stands still while the streamer moves about. The face tracker already returns where the head is;
only its rotation was used. Measured with a test portrait at five sizes: distance is right to about 5%, noise
about 0.2 cm.

## What the user sees
- Closer to the screen: the avatar comes closer and bends a little. Further away: it steps back.
- Sideways: the body leans that way, feet stay where they are. Follows Mirror mode like everything else.
- The face keeps the direction of the real head; leaning the body doesn't tip it.
- **Body lean** heading in the Camera/mic tab: a switch (on) and a strength slider.

## Rules
- The resting position is the average of the first second with a face after the camera starts. Recenter (C)
  sets it again.
- About 15 cm (22% of the distance) is a full lean. Under about 1 cm nothing moves. It eases into a limit,
  and moves less the closer the view is, so the face never comes through the screen.
- Measured at the neck, not at the face, so turning, nodding or tilting only the head keeps the body still.
  Where the neck is under the tracker's origin (9 cm down, 5 cm back) is an estimate: check with a real person.
- Face lost, Demo, Still or switched off: glides back to standing straight.
- Works for skins and models. Arms at rest hang down; arms that follow the hands keep their direction.

## Fixed with it
In Mirror mode the head turned and tilted the opposite way from the eyes, brows and arms (measured on the real
tracker: a face turned to its own left gives a positive turn, which is screen right on the avatar). The lean
would have made it plain to see. "Flip left/right turning" could only repair the head by breaking the eyes, so
a tick saved before this change is removed: the head keeps the direction it had with the tick.

## Approaches
- A: bend at the waist, feet still. Lively, but the front goes dark and the neck seam shows when leaning in.
- B: slide the whole avatar. No seams, but stiff, and it skates in the full-body view.
- **C, picked: forward = step in plus a small bend; sideways = lean with the feet still.**
