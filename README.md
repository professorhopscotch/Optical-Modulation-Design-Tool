# Optical Modulator Tool

Open `index.html` in a browser to use the drag-and-drop photonic modulator canvas.
See `docs/MAINTAINING.md` for architecture and maintenance guidance.

Highlights
- Drag blocks from the palette to the canvas.
- Drag from port to port to connect (output to input).
- Click any optical or RF port to toggle a floating spectrum plot.
- Double-click any block to open a plot on its primary output port.
- Close plots with the × button on the plot header.
- Use the Bias toggle in the toolbar to switch between π and rad display.
- Plots can be resized from the lower-right corner.
- Plot controls include Grid and Axes toggles.
- Axes toggle now includes a labeled y-axis.
- Time-domain plot mode is available from the plot display dropdown.
- Plots can be expanded for a larger view.
- Global Noise toggle plus per-plot Noise (Off/Total/Stack) overlays for PD outputs.
- Select a block to edit its parameters in the Properties panel.
- New detector blocks: Photodetector, Balanced PD, and Coherent RX (I/Q).
- Optical Filter block (rectangular passband with phase + group delay).
- DPMZM block added (dual‑parallel MZM with parent MZI trim and RF split/phase bias).
- RF Splitter supports variable output ratio (power split).
- Optical sources include RIN and linewidth settings (linewidth visualized on optical plots).
- Zoom with toolbar controls or mouse wheel.
- Two-finger trackpad scroll pans the canvas.
- Trackpad pinch uses cumulative pinch separation for zoom and gesture centroid for pan.
- Safari/iPad gesture events are supported for pinch-to-zoom navigation.
- Touch pinch supports simultaneous zoom + pan (drawing-app style).
- Use Fit Diagram to frame all blocks currently in the diagram.
- Delete selected blocks with Delete/Backspace or the Delete Block button.
- Pan with Space + drag, middle mouse drag, right mouse drag, or touch drag.
- Drag on empty canvas to box-select, and Shift-click or Shift-drag to add to selection.
- Pinch on touch devices to zoom.
- Click a connection to select it, then press Delete/Backspace or use the Properties panel to remove it.
- Select "Intensity (dB)" in a spectrum plot to view the dB-scaled magnitude.
- Numeric properties include sliders; adjust the min/max fields to set your preferred range.
- Slider resolution adapts to the range for finer control over small spans.
- RF Source output can be specified by amplitude or power + impedance.
- Phase shifter and MZM bias values are expressed in multiples of π.
- Save, Save As, and load diagrams with the toolbar buttons (JSON, human-readable).
- Autosave stores a local recovery copy without overwriting manual saves.
- Diagram JSON includes a small embedded thumbnail.
- Autosave status is shown in the toolbar.
