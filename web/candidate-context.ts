import { createContext, useContext } from "react";
import type { CandidateProfile } from "./candidate-types";
export const CandidateContext=createContext<CandidateProfile|null>(null);
export const useCandidate=()=>useContext(CandidateContext);
