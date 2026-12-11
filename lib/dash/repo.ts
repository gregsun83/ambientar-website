import { dataDriver } from "../auth/config";
import type { StoredConn } from "../connect/store";
import { loadState as sqLoad, runCommand as sqRun } from "./db";
import { mutate as sqMutate, readDb as sqRead } from "../connect/store";
import { pgLoadState, pgReadConns, pgRunCommand, pgWriteConns } from "./pg";
import type { Access } from "./access";
import type { Cmd } from "./reducers";
import type { DashState } from "./types";

// ONE entry point for dashboard data. Every call is scoped by the Access the server derived (agency + workspace): routes never pass a workspace from the request.
export const repo = {
  async loadState(a: Access): Promise<DashState> { return dataDriver() === "supabase" ? pgLoadState(a.agency) : sqLoad(a.ws); },
  async runCommand(a: Access, cmd: Cmd): Promise<{ state: DashState; id?: string }> { return dataDriver() === "supabase" ? pgRunCommand(a.agency, cmd) : sqRun(a.ws, cmd); },
  async conns(a: Access): Promise<Record<string, StoredConn>> { return dataDriver() === "supabase" ? pgReadConns(a.agency) : sqRead(a.ws).conns; },
  async mutateConns<T>(a: Access, fn: (c: Record<string, StoredConn>) => T): Promise<T> {
    if (dataDriver() !== "supabase") return sqMutate(a.ws, (d) => fn(d.conns));
    const before = await pgReadConns(a.agency), work = JSON.parse(JSON.stringify(before)) as Record<string, StoredConn>, r = fn(work);
    await pgWriteConns(a.agency, before, work); return r;
  },
};
