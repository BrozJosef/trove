## What changed

<!-- One or two sentences in product terms: what can a member do now, or what's fixed. Merging puts it live. -->

## Why, and the yes

<!-- A fix: say what was broken. Anything a member would notice as new: link the proposal and quote the yes
     (who, when). CONTRIBUTING.md, "What needs a yes". If you or your agent still have a doubt, say it here. -->

## Screenshots

<!-- For anything visible: yours at desktop and phone width, beside the nearest existing screen.
     Name anything that isn't already in docs/design/system.md. -->

## How it was checked

- [ ] `python3 scripts/check.py` passes
- [ ] Walked through it in the running app, including the screens before and after (desktop and phone for UI)
- [ ] The docs are still true (docs/trove.md for a product decision, docs/design/system.md for a new pattern)

Only if it applies:

- [ ] API route or model changed: regenerated the client and committed it
- [ ] Prompt changed: ran its evals, difference described below
- [ ] Stored documents changed shape: old ones still read correctly (say how)
- [ ] New setting: also in `render.yaml`, and Josef has set it on Render
