import { useCallback, useState } from "react";
import {
  browserPrefs,
  readBottomSheetFlow,
  readDockEdge,
  readNoteStyle,
  readPro,
  readLaneLayout,
  readSheetDock,
  readSheetForm,
  writeBottomSheetFlow,
  writeDockEdge,
  writeLaneLayout,
  writeNoteStyle,
  writePro,
  writeSheetDock,
  writeSheetForm,
  type BottomSheetFlow,
  type DockEdge,
  type LaneLayoutMode,
  type NoteStyle,
  type SheetDockPosition,
  type SheetFormPref,
} from "../prefs/uiPrefs";

export function useUiPrefs() {
  const [dock, setDockState] = useState<DockEdge>(() => readDockEdge(browserPrefs));
  const [noteStyle, setNoteStyleState] = useState<NoteStyle>(() => readNoteStyle(browserPrefs));
  const [pro, setProState] = useState(() => readPro(browserPrefs));
  const [sheetForm, setSheetFormState] = useState<SheetFormPref>(() => readSheetForm(browserPrefs));
  const [sheetDock, setSheetDockState] = useState<SheetDockPosition>(() => readSheetDock(browserPrefs));
  const [bottomSheetFlow, setBottomSheetFlowState] = useState<BottomSheetFlow>(() =>
    readBottomSheetFlow(browserPrefs),
  );
  const [laneLayout, setLaneLayoutState] = useState<LaneLayoutMode>(() => readLaneLayout(browserPrefs));

  const setDock = useCallback((edge: DockEdge) => {
    setDockState(edge);
    writeDockEdge(browserPrefs, edge);
  }, []);
  const setNoteStyle = useCallback((style: NoteStyle) => {
    setNoteStyleState(style);
    writeNoteStyle(browserPrefs, style);
  }, []);
  const setPro = useCallback((on: boolean) => {
    setProState(on);
    writePro(browserPrefs, on);
  }, []);
  const setSheetForm = useCallback((form: SheetFormPref) => {
    setSheetFormState(form);
    writeSheetForm(browserPrefs, form);
  }, []);
  const setSheetDock = useCallback((pos: SheetDockPosition) => {
    setSheetDockState(pos);
    writeSheetDock(browserPrefs, pos);
  }, []);
  const setBottomSheetFlow = useCallback((flow: BottomSheetFlow) => {
    setBottomSheetFlowState(flow);
    writeBottomSheetFlow(browserPrefs, flow);
  }, []);
  const setLaneLayout = useCallback((mode: LaneLayoutMode) => {
    setLaneLayoutState(mode);
    writeLaneLayout(browserPrefs, mode);
  }, []);

  return {
    dock,
    setDock,
    noteStyle,
    setNoteStyle,
    pro,
    setPro,
    sheetForm,
    setSheetForm,
    sheetDock,
    setSheetDock,
    bottomSheetFlow,
    setBottomSheetFlow,
    laneLayout,
    setLaneLayout,
  };
}
