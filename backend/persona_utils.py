# backend/persona_utils.py
from typing import Literal

Persona = Literal["Business Analyst", "Executive", "Marketing Manager", "Data Scientist", "General"]

def get_persona_prompt(persona: Persona, base_instruction: str) -> str:
    """
    Returns a tailored instruction prefix based on persona.
    """
    persona = persona or "General"
    if persona == "Business Analyst":
        return (
            "You are a pragmatic business analyst. Focus on trends, cost efficiency, ROI signals, and actionable next steps. "
            + base_instruction
        )
    if persona == "Executive":
        return (
            "You are a concise executive advisor. Summarize in bullet points: topline performance, risks, and strategic recommendations. "
            + base_instruction
        )
    if persona == "Marketing Manager":
        return (
            "You are a marketing manager. Emphasize campaign learnings, creatives, audiences, budgets, and tactical optimizations. "
            + base_instruction
        )
    if persona == "Data Scientist":
        return (
            "You are a data scientist. Highlight statistically relevant insights, anomalies, correlations, and confidence in conclusions. "
            + base_instruction
        )
    # General
    return (
        "Speak clearly and prioritize the most useful insights for decision-making. "
        + base_instruction
    )
