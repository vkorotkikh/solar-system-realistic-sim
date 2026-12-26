import { traceFieldLines, type FieldLines } from './fieldLines';
import { igrf14 } from './igrf14';
import { dipoleNorth, type Vec3 } from './solarFrame';
import { stormField, type StormDrivers } from './stormField';

export interface TraceRequest { readonly jdTdb: number; readonly unixMs: number; readonly drivers: StormDrivers }
export interface TraceReply { readonly lines: FieldLines; readonly north: Vec3 }

const scope = self as unknown as {
  onmessage: (event: MessageEvent<TraceRequest>) => void;
  postMessage(reply: TraceReply, transfer: Transferable[]): void;
};

scope.onmessage = ({ data: { jdTdb, unixMs, drivers } }) => {
  const lines = traceFieldLines(stormField(igrf14, jdTdb, unixMs, drivers));
  scope.postMessage({ lines, north: dipoleNorth(igrf14, jdTdb) }, [lines.positions.buffer, lines.open.buffer]);
};
