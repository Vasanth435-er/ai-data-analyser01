// src/SelectionContext.jsx
import React, { createContext, useState } from "react";
 
export const SelectionContext = createContext({
  selectionType: "single",
  setSelectionType: () => {},
  persona: "Data Analyst",
  setPersona: () => {},
});
 
export function SelectionProvider({ children }) {
  const [selectionType, setSelectionType] = useState("single");
  // Persona options should match those in App.jsx
  const [persona, setPersona] = useState("Data Analyst");

  return (
    <SelectionContext.Provider value={{ selectionType, setSelectionType, persona, setPersona }}>
      {children}
    </SelectionContext.Provider>
  );
}
 