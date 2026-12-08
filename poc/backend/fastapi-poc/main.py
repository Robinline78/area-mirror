from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI(
    title="AREA Backend POC",
    description="Documentation de la POC backend avec Python et FastAPI.",
    version="1.0.0"
)


# Structure des données reçues
class CreateWorkflowDTO(BaseModel):
    name: str = Field(
        min_length=1,
        max_length=100,
        description="Nom du workflow",
        examples=["Mon premier workflow"]
    )

    description: str | None = Field(
        default=None,
        max_length=500,
        description="Description facultative du workflow"
    )


# GET /health
@app.get("/health", tags=["Health"])
def check_health():
    return {
        "status": "ok",
        "message": "FastAPI is running"
    }


# POST /workflows
@app.post(
    "/workflows",
    status_code=201,
    tags=["Workflows"],
    summary="Créer un workflow",
    description="Reçoit et valide les informations d'un workflow."
)
def create_workflow(workflow: CreateWorkflowDTO):
    return {
        "message": "Workflow reçu avec succès",
        "workflow": workflow
    }