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
    console_errors = []
    page_errors = []
    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    page.on("dialog", lambda dialog: dialog.dismiss())
    page.add_init_script("localStorage.clear();")
    page.goto(FILE_URL, wait_until="domcontentloaded")
    page.wait_for_selector("#canvas")

    # Interactive gestures + plot controls
    source = page.locator(".palette-item", has_text="Optical Source")
    canvas = page.locator("#canvas-container")
    source.drag_to(canvas, target_position={"x": 320, "y": 220})
    page.evaluate(
        """
        () => {
          const firstOptical = Array.from(portIndex.keys()).find((id) => id.includes("optOut"));
          if (firstOptical) {
            togglePlot(firstOptical);
          }
        }
        """
    )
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
        expand = plot.locator(".plot-expand")
        if expand.count() > 0:
            expand.click()
            expand.click()
        # switch to time mode
        plot.locator("select").first.select_option("time")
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

    # Toggle bias display + noise
    page.locator("#bias-toggle").click()
    page.locator("#noise-toggle").click()
    page.locator("#noise-toggle").click()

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

          // Optical filter test (out of band attenuation)
          createNode("opticalSource", 140, 820);
          createNode("opticalFilter", 360, 820);
          const srcG = nodes.find((n) => n.type === "opticalSource" && n.x === 140 && n.y === 820);
          const filt = nodes.find((n) => n.type === "opticalFilter");
          srcG.params.frequency = 5;
          srcG.params.amplitude = 1;
          filt.params.centerFrequency = 0;
          filt.params.bandwidth = 1;
          filt.params.stopAttenDb = 40;
          connectPorts(`${srcG.id}:optOut`, `${filt.id}:optIn`);

          const afterFilter = computeSignals().optical.get(`${filt.id}:optOut`) || new Map();
          const filterTone = afterFilter.get(5);
          const filterMag = filterTone ? Math.hypot(filterTone.re, filterTone.im) : 0;

          // Linewidth test
          srcA.params.linewidth = 0.5;
          const linewidthTone = computeSignals().optical.get(`${carrierCoupler.id}:outB`)?.get(0);
          const linewidthVal = linewidthTone ? computeToneLinewidth(linewidthTone) : 0;

          return {
            carrierOutA: getMag(carrierOutA, 0),
            carrierOutB: getMag(carrierOutB, 0),
            sidebandOutA: getMag(sidebandOutA, 1),
            sidebandOutB: getMag(sidebandOutB, 1),
            filterMag,
            linewidthVal,
            pdBeat: (() => {
              createNode("opticalSource", 780, 160); // srcE
              createNode("opticalSource", 780, 300); // srcF
              createNode("directionalCoupler", 1000, 220); // mixCoupler
              createNode("photodetector", 1220, 220); // pd

              const srcE = nodes.find((n) => n.type === "opticalSource" && n.x === 780 && n.y === 160);
              const srcF = nodes.find((n) => n.type === "opticalSource" && n.x === 780 && n.y === 300);
              const mixCoupler = nodes.find((n) => n.type === "directionalCoupler" && n.x === 1000 && n.y === 220);
              const pd = nodes.find((n) => n.type === "photodetector" && n.x === 1220 && n.y === 220);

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

              const result = computeSignals();
              const pdSignals = result.rf;
              const pdOut = pdSignals.get(`${pd.id}:rfOut`) || new Map();
              const noise = computeNoiseForPort(`${pd.id}:rfOut`, result.optical);
              return {
                beat: getMag(pdOut, 1),
                noiseTotal: noise ? noise.totalVariance : null,
              };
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

    # UI regression checks: selection box, delete connection, plot close
    ui_result = page.evaluate(
        """
        () => {
          resetCanvas();
          createNode("opticalSource", 120, 120);
          createNode("directionalCoupler", 360, 120);
          connectPorts("node-1:optOut", "node-2:inA");
          const connId = connections[0]?.id || null;
          togglePlot("node-1:optOut");
          const plotCount = plots.size;
          if (connId) {
            deleteConnection(connId);
          }
          const remainingConnections = connections.length;
          const plotStillThere = plots.size === plotCount;
          if (plotStillThere) {
            togglePlot("node-1:optOut");
          }
          return {
            connDeleted: remainingConnections === 0,
            plotOpened: plotCount === 1,
            plotClosed: plots.size === 0,
          };
        }
        """
    )
    print("UI checks:", ui_result)

    if console_errors:
        print("Console errors:", console_errors)
    if page_errors:
        print("Page errors:", page_errors)

    page.screenshot(path="playwright_snapshot.png", full_page=True)

    browser.close()
