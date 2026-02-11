from pathlib import Path
from playwright.sync_api import sync_playwright

FILE_URL = Path("index.html").resolve().as_uri()

headless_shell = Path.home() / "Library/Caches/ms-playwright/chromium_headless_shell-1208/chrome-headless-shell-mac-arm64/chrome-headless-shell"

with sync_playwright() as p:
    if headless_shell.exists():
        browser = p.chromium.launch(headless=True, executable_path=str(headless_shell))
    else:
        browser = p.chromium.launch(headless=True)

    page = browser.new_page(viewport={"width": 1400, "height": 900})
    page.goto(FILE_URL, wait_until="domcontentloaded")
    page.wait_for_selector("#canvas")

    # Interactive gestures
    source = page.locator(".palette-item", has_text="Optical Source")
    canvas = page.locator("#canvas-container")
    source.drag_to(canvas, target_position={"x": 320, "y": 220})
    page.locator(".port.optical").first.click()
    # Toggle axes + grid and resize plot
    plot = page.locator(".plot-window").first
    if plot.count() > 0:
        plot.locator("label:has-text(\"Axes\") input").click()
        plot.locator("label:has-text(\"Grid\") input").click()
        resize_handle = plot.locator(".plot-resize")
        if resize_handle.count() > 0:
            box = resize_handle.bounding_box()
            if box:
                page.mouse.move(box["x"] + 2, box["y"] + 2)
                page.mouse.down()
                page.mouse.move(box["x"] + 80, box["y"] + 60)
                page.mouse.up()
    page.mouse.move(700, 450)
    page.mouse.wheel(0, -400)
    page.keyboard.down("Space")
    page.mouse.move(700, 450)
    page.mouse.down()
    page.mouse.move(760, 520)
    page.mouse.up()
    page.keyboard.up("Space")
    page.mouse.move(300, 300)
    page.mouse.down()
    page.mouse.move(700, 600)
    page.mouse.up()
    page.keyboard.press("Delete")
    page.wait_for_timeout(1200)

    # Toggle bias display
    page.locator("#bias-toggle").click()

    # Add DPMZM and connect to sources
    dpmzm = page.locator(".palette-item", has_text="DPMZM")
    dpmzm.drag_to(canvas, target_position={"x": 820, "y": 260})
    page.evaluate(
        """
        () => {
          const optical = nodes.find((n) => n.type === "opticalSource");
          const dpmzm = nodes.find((n) => n.type === "dpmzm");
          const rf = nodes.find((n) => n.type === "rfSource");
          if (optical && dpmzm) {
            connectPorts(`${optical.id}:optOut`, `${dpmzm.id}:optIn`);
          }
          if (rf && dpmzm) {
            connectPorts(`${rf.id}:rfOut`, `${dpmzm.id}:rfIn`);
          }
        }
        """
    )

    page.evaluate(
        """
        () => {
          const dpmzm = nodes.find((n) => n.type === "dpmzm");
          if (dpmzm) {
            togglePlot(`${dpmzm.id}:optOut`);
          }
        }
        """
    )

    # Interference test: carriers (existing) and sideband interference with phase shifters
    result = page.evaluate(
        """
        () => {
          resetCanvas();
          // Carrier interference test (two sources into coupler)
          createNode("opticalSource", 140, 160); // srcA
          createNode("opticalSource", 140, 300); // srcB
          createNode("directionalCoupler", 380, 220); // carrierCoupler

          const srcA = nodes[0];
          const srcB = nodes[1];
          const carrierCoupler = nodes[2];

          srcA.params.amplitude = 1;
          srcA.params.phase = 0;
          srcA.params.frequency = 0;

          srcB.params.amplitude = 1;
          srcB.params.phase = 90;
          srcB.params.frequency = 0;

          carrierCoupler.params.coupling = 0.5;

          connectPorts(`${srcA.id}:optOut`, `${carrierCoupler.id}:inA`);
          connectPorts(`${srcB.id}:optOut`, `${carrierCoupler.id}:inB`);

          // Sideband interference test (two phase shifters into coupler)
          createNode("opticalSource", 140, 470); // srcC
          createNode("opticalSource", 140, 610); // srcD
          createNode("phaseShifter", 320, 470); // ps1
          createNode("phaseShifter", 320, 610); // ps2
          createNode("rfSource", 140, 740); // rf1
          createNode("rfSource", 320, 740); // rf2
          createNode("directionalCoupler", 560, 540); // sidebandCoupler

          const srcC = nodes[3];
          const srcD = nodes[4];
          const ps1 = nodes[5];
          const ps2 = nodes[6];
          const rf1 = nodes[7];
          const rf2 = nodes[8];
          const sidebandCoupler = nodes[9];

          srcC.params.amplitude = 1;
          srcC.params.phase = 0;
          srcC.params.frequency = 0;

          srcD.params.amplitude = 1;
          srcD.params.phase = 0;
          srcD.params.frequency = 0;

          rf1.params.frequency = 1;
          rf1.params.amplitude = 0.8;
          rf1.params.phase = 0;

          rf2.params.frequency = 1;
          rf2.params.amplitude = 0.8;
          rf2.params.phase = 90;

          ps1.params.bias = 0;
          ps2.params.bias = 0;
          ps1.params.harmonicOrder = 3;
          ps2.params.harmonicOrder = 3;

          sidebandCoupler.params.coupling = 0.5;

          connectPorts(`${srcC.id}:optOut`, `${ps1.id}:optIn`);
          connectPorts(`${srcD.id}:optOut`, `${ps2.id}:optIn`);
          connectPorts(`${rf1.id}:rfOut`, `${ps1.id}:rfIn`);
          connectPorts(`${rf2.id}:rfOut`, `${ps2.id}:rfIn`);
          connectPorts(`${ps1.id}:optOut`, `${sidebandCoupler.id}:inA`);
          connectPorts(`${ps2.id}:optOut`, `${sidebandCoupler.id}:inB`);

          const signals = computeSignals().optical;
          const carrierOutA = signals.get(`${carrierCoupler.id}:outA`) || new Map();
          const carrierOutB = signals.get(`${carrierCoupler.id}:outB`) || new Map();
          const sidebandOutA = signals.get(`${sidebandCoupler.id}:outA`) || new Map();
          const sidebandOutB = signals.get(`${sidebandCoupler.id}:outB`) || new Map();

          const getMag = (map, freq) => {
            const tone = map.get(freq);
            if (!tone) return 0;
            return Math.hypot(tone.re, tone.im);
          };

          return {
            carrierOutA: getMag(carrierOutA, 0),
            carrierOutB: getMag(carrierOutB, 0),
            sidebandOutA: getMag(sidebandOutA, 1),
            sidebandOutB: getMag(sidebandOutB, 1),
            pdBeat: (() => {
              createNode("opticalSource", 780, 160); // srcE
              createNode("opticalSource", 780, 300); // srcF
              createNode("directionalCoupler", 1000, 220); // mixCoupler
              createNode("photodetector", 1220, 220); // pd

              const srcE = nodes[10];
              const srcF = nodes[11];
              const mixCoupler = nodes[12];
              const pd = nodes[13];

              srcE.params.frequency = 0;
              srcE.params.amplitude = 1;
              srcE.params.phase = 0;

              srcF.params.frequency = 1;
              srcF.params.amplitude = 1;
              srcF.params.phase = 0;

              mixCoupler.params.coupling = 0.5;

              connectPorts(`${srcE.id}:optOut`, `${mixCoupler.id}:inA`);
              connectPorts(`${srcF.id}:optOut`, `${mixCoupler.id}:inB`);
              connectPorts(`${mixCoupler.id}:outA`, `${pd.id}:optIn`);

              const pdSignals = computeSignals().rf;
              const pdOut = pdSignals.get(`${pd.id}:rfOut`) || new Map();
              return getMag(pdOut, 1);
            })(),
          };
        }
        """
    )

    print("Interference check (magnitude):", result)

    autosave_state = page.evaluate(
        """
        () => {
          try {
            const raw = localStorage.getItem("photonic-diagram-autosave-v1");
            return raw ? JSON.parse(raw).savedBy : null;
          } catch (err) {
            return null;
          }
        }
        """
    )
    print("Autosave state:", autosave_state)

    page.screenshot(path="playwright_snapshot.png", full_page=True)

    browser.close()
