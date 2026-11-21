"""Validate HTTP requests and model responses."""
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator
from .cv import MAX_CV_TEXT

Mode = Literal["ai"]
# Accept a real job title while keeping legacy role IDs valid for saved sessions.
Role = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Focus = Literal["teamwork", "problem", "leadership", "learning"]

class Schema(BaseModel):
    model_config = ConfigDict(extra="forbid")

class Question(Schema):
    id: str = Field(min_length=1, max_length=100)
    text: str = Field(min_length=10, max_length=1500)
    hint: str = Field(max_length=1000)
    cvEvidence: str = Field(default="", max_length=600)
    roleRelevance: str = Field(default="", max_length=800)

class QuestionContext(Schema):
    cvEvidence: str = Field(default="", max_length=600)
    roleRelevance: str = Field(default="", max_length=800)

class QuestionRequest(Schema):
    role: Role = "general"
    focus: Focus = "teamwork"
    count: int = Field(default=1, ge=1, le=3)
    mode: Mode = "ai"
    cv_text: str = Field(default="", max_length=MAX_CV_TEXT)

class AnswerRequest(Schema):
    role: Role = "general"
    focus: Focus = "teamwork"
    question: str = Field(min_length=10, max_length=1500)
    answer: str = Field(min_length=10, max_length=25000)
    mode: Mode = "ai"
    question_context: QuestionContext | None = None

    @field_validator("answer", "question")
    @classmethod
    def reject_blank(cls, value):
        if len(value.strip()) < 10:
            raise ValueError("Enter at least 10 characters, excluding spaces at the start and end.")
        return value

class CoachRequest(AnswerRequest):
    kind: Literal["structure", "evidence", "next"]

class Signal(Schema):
    key: Literal["S", "T", "A", "R"]
    label: str = Field(max_length=100)
    title: str = Field(max_length=100)
    found: bool
    evidence: str = Field(max_length=1200)
    suggestion: str = Field(max_length=1200)

class Strength(Schema):
    title: str = Field(max_length=200)
    detail: str = Field(max_length=1500)
    evidence: str = Field(max_length=1200)

class Improvement(Schema):
    title: str = Field(max_length=200)
    detail: str = Field(max_length=1500)

class Feedback(Schema):
    wordCount: int = Field(ge=0)
    signals: list[Signal] = Field(min_length=4, max_length=4)
    strengths: list[Strength] = Field(max_length=3)
    improvements: list[Improvement] = Field(max_length=4)
    followUp: str = Field(max_length=1500)
    note: str = Field(max_length=1500)

    @model_validator(mode="after")
    def four_different_signals(self):
        if {s.key for s in self.signals} != {"S", "T", "A", "R"}:
            raise ValueError("STAR signals must contain S, T, A and R exactly once")
        return self

class QuestionOutput(Schema):
    questions: list[Question] = Field(min_length=1, max_length=3)

class PersonalizedQuestion(Schema):
    id: str = Field(min_length=1, max_length=100)
    text: str = Field(min_length=10, max_length=1500)
    hint: str = Field(max_length=1000)
    cvSourceId: str = Field(pattern=r"^cv-[1-9][0-9]*$", max_length=20)
    roleRelevance: str = Field(min_length=5, max_length=800)

class PersonalizedQuestionOutput(Schema):
    questions: list[PersonalizedQuestion] = Field(min_length=1, max_length=3)

class FollowUpOutput(Schema):
    followUp: str = Field(min_length=10, max_length=1500)

class CoachOutput(Schema):
    reply: str = Field(min_length=1, max_length=5000)
