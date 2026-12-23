# The Last Ornament

Holly is a tiny Christmas elf carrying a fallen brass star on a leather pack. Take her from the sofa to the top of the Christmas tree. Midnight waits for you. In Story, each chapter adds a page to Holly’s Christmas book.

[Play The Last Ornament](https://tests.jazii.dev/tests/gpt-6-3-astra-the-last-ornament/)

![Holly riding the toy train in Midnight Express](art/gameplay.jpg)

## Play offline

Follow [Build from source](#build-from-source) below, then open **dist/The Last Ornament.html** in desktop Chrome or Edge with WebGL 2 and hardware acceleration. Allow time for the room and lights to load. Choose **Begin story** to play. Press **Esc** for goals, restart, settings and level selection. Settings control sound, graphics quality and control hints.

Choose **By the fire** from the title or pause menu for the sleeping cat, the tree or a steaming cup of cocoa. Click the music box keys or play **A S D F G**. Press **Esc** to return.

Clear each level to unlock the next one. Each offers a completion star and two bonus stars. In Story, collect sparks, land near lights and illuminate track tiles for the bonuses. You keep collected lights through falls. The game stores records and settings in local browser storage. Reopen the same file in the same browser profile to continue. A **Session only** label means the browser blocked saving.

| Level | Controls and objective |
| --- | --- |
| The Velvet Run | Move with **WASD**. Jump onto the star pillow with **W + Space**. Balance with **A/D** on the ribbon, collect four sparks to shorten the last lantern sequence, then press **E** at the lever. |
| Frostlight Creek | Jump with **W + Space** and steer with **A/D** across nine drifting floes and three piers. Press **E** at each pier, then echo the lanterns with **A**, **W** and **D**. Press **E** to repeat a pattern or return to the station after the final signal. |
| The Switchyard | Connect the inlet on the top left to the outlet on the bottom right. Click to turn a tile clockwise or select it with the arrow keys and press **Enter**. Dispatch each of three boards. Expert rewards staying within each turn budget and finishing within 90 seconds. |
| Midnight Express | Press **E** at the lever and **W + Space** to board. Step with **A/D** to catch three sparks. Press **Space** when the roof strip lights up. After two catches in Story the cat lifts its paw. |
| The Treetop Waltz | Jump up the gifts, then hold **W** and steer with **A/D** as the drums bounce Holly up the tree. Release **W** on a drum to rest in Story. Use **W + Space** to relaunch. After eight notes, press **E** at the socket. Choose **Stay** to watch the room or **Replay** to return to the sofa. |

Clear all five Story levels to unlock **Expert** in Level select or Settings. Expert keeps separate records, extends lantern patterns, gives less time to recover from a ribbon slip, increases board sizes, narrows the spark pickup window and removes cat assistance.

## Build from source

Use Node.js 24 and npm from the repository root. Windows users can use `npm.cmd`. Dependency installation needs registry access or a populated npm cache.

```sh
npm ci
node node_modules/typescript/bin/tsc --noEmit --noUnusedLocals --noUnusedParameters
npm test
npm run portable
```

The last command produces both the Vite site and the self-contained `dist/The Last Ornament.html`. Vite emits a bundle size advisory for the single entry point. The packager embeds the production module and 104 local assets, including menu art, fonts and their licenses.

For hosting under a subdirectory, run `npm run build -- --base ./` and publish the resulting `dist/` directory.

Run `npm run dev` for development. Keys **1–6** in development jump to the sofa, ribbon, station, train, climb and summit. The stream starts at the station.

For browser checks, leave the development server running on port 5173 and set `CHROME_PATH` to your Chrome executable. The default path and ANGLE D3D11 flags target the Windows test machine. Run these from the project root after building.

```sh
node tools/check.mjs
node tools/inspect.mjs 0 42 350 765 1030 2055 2450 2495 2535 2552 2865 3380 3550 3850 replay
node rescue-check.mjs
node --experimental-strip-types tools/offline-route.mjs
node --experimental-strip-types tools/offline-route.mjs assist
```

The capture scripts save game-camera JPEGs in the parent directory. They use fixed-step inputs from `tools/route-input.ts`. The rescue script deliberately misses both jumps.

The two offline runs open the portable file at 960 × 540 with networking disabled. They send scripted keyboard events and read the randomized lantern hints from the page. The first clears Story, reloads the file, verifies progress, clears Expert and chooses Replay at midnight. The second misses both jumps, passes under the raised paw and chooses Stay.

## Art and sound

- **39 GLBs** comprise the adapted Tripo elf and tabby plus 37 Tripo prop and exterior meshes. The models are in `public/assets/models`. The registry in `src/props.ts` normalizes geometry and assigns local materials to groups of triangles. The 37 props came from geometry-only generation.
- The elf uses the Holly concept generated with GPT Image 2 through Tripo. A front-view texture derived from Holly lives in `tools/portrait/holly.jpg`. Blender builds the cheeks, eye sockets, ears and four facial blend shapes in `tools/portrait.py`. The body, cap and boots use the fitted Tripo mesh. Three.js adds curls, the leather pack, scarf, gaze, blinking and ear reactions.
- Blender fits both characters. The finished tabby has a separate foreleg sculpt running from the shoulder to the tips of the toes. Three.js builds the skeletons, skin weights and motion at load time. Holly's ankles, wrists, expression, cap, bell and scarf move independently. A separate star moves from the back mount to the summit socket. The cat rests its jaw on a folded paw. A separate foreleg follows the shoulder blade, elbow and wrist. The toes compress with the train suspension. Breathing, ear turns, whiskers, nose and eight tail joints animate the cat. The hearth and close train views add directional hair.
- Three.js also constructs the playable ribbon surface, seat deformation, moving handle, roof details, drum skins, fir sprays, support wires, water, fire and small trim. The ribbon path drives both the simulated slide and the fabric mesh. A depth pass resolves overlapping needles before shading the branches.
- **33 texture files** include processed Poly Haven maps, the snowy forest view, supplied reference details and locally generated surfaces. **21 ElevenLabs MP3s** supply music and effects. Web Audio mixes the score, ambient loops and game events.

### Editable art

The game builds directly from the processed assets in `public/assets/`. The following files are for artists working on the models and textures.

- Open [Holly rig.blend](art/blender/Holly%20rig.blend) in Blender 5. The first scene contains Holly’s 23-bone rig and a 120-frame wave. Switch to the second scene to inspect all 39 original models. The game animates Holly procedurally in TypeScript.
- [Tripo exports](art/tripo/) pair each original GLB with its PNG preview. [Holly’s concept](art/Holly.png) and the [tabby artwork](art/tabby/) include the character references and painted coat.
- [Blender scripts](art/blender/) cover the model gallery, rig and wave. [Poly Haven materials](art/materials/) supply the texture maps and winter panorama used by the Python tools.

To experiment with model preparation, work in a separate checkout because these scripts overwrite processed assets. Run them from the repository root with Python, Blender 5’s `bpy`, NumPy, SciPy, Pillow and OpenCV.

```sh
python tools/characters.py
python tools/sculpt.py
python tools/props.py
```

The first script fits Holly and creates an intermediate tabby mesh in `art/tabby/catbase.glb`. The second combines the fitted mesh with the painted coat and a separate foreleg. The last script reduces triangle counts on selected props.

## Verification

The simulation checks cover the whole route, including falls, lantern mistakes, both rescues, drum checkpoints and the finale. Campaign tests check both difficulties, records and generated Switchyard boards. The offline scripts drive keyboard events at 60 simulation steps per second, read randomized lantern cues from the page and verify stars, difficulty selection, pause, level locks, Stay and Replay.

The graphics check uses Windows Chrome with ANGLE D3D11 on a Tesla T4. It measures the boots, wrists, cat paw, drum heads and star against the scene geometry. During the three train pickups the largest measured wrist movement relative to the coach was 4.83 mm per step. The check allows up to 3 mm of movement between the middle toe and the coach during each of the two seam contacts. The check also decodes 21 audio clips and prints eight moving 1920 × 1080 samples of 90 browser intervals each.

## Remaining limitations

Frame rates vary by scene and machine. The cat’s wrist and upper leg can look rounded and the coat changes colour where the new foreleg meets the original paw. Holly’s curls are stylized, the animation uses procedural joints and some props share finishes. Rigid scenery stays fixed. Scripted keyboard tests use a fixed clock and synthetic events. The 1080p benchmark runs separately at browser speed.

## License

The Last Ornament is available under the [MIT License](LICENSE). Third-party assets retain their own licenses, including the SIL Open Font License for [Cinzel](public/assets/art/display-license.txt) and [Cormorant](public/assets/art/serif-license.txt).
