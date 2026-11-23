export type ProtocolField = { label: string; kind: "text" | "number" | "choice"; required: boolean };
export type TimerStep = { label: string; minutes: number };
export type Template = {
  id: string;
  name: string;
  fields: ProtocolField[];
  revision: string;
  timers: TimerStep[];
};
