# The installation films

The hero and "How it works" animations are pictures rendered ahead of time in Blender, then scrubbed by scroll (`film.js`).

To change them (needs Blender, `cwebp`, and Python with Pillow; made on a Mac):

1. `python3 artwork.py "FOR SALE"` draws the sign, riders and arrow. Put your own wording in the quotes.
2. Delete `frames/`, then run `./render.sh`. It takes 3 to 5 hours on an M1 Mac (keep it plugged in) and carries on where it left off if stopped.
3. `python3 check.py` lists any frames that came out faulty. Delete those and run `./render.sh` again.
4. `./pack.sh` compresses the frames into `film/`.
5. `blender -b --factory-startup -P motion.py` writes `film/motion.json`, the camera path the player uses to glide between frames. Needed whenever camera moves, timing or frame counts change.
6. Raise `VERSION` in `film.js`, and the `?v=` of the two poster pictures in `styles.css`, so browsers fetch the new pictures.

- `scene.py`: the house, garden, sign and tools
- `film.py`: camera moves and timing. The on-page captions and readouts in `index.html` and `app.js` follow the same timings.
