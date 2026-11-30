package main

import (
	"net/http"

	"github.com/gin-gonic/gin"
	swaggerFiles "github.com/swaggo/files"
	ginSwagger "github.com/swaggo/gin-swagger"

	_ "area-gin-poc/docs"
)

// Structure des données reçues
type CreateWorkflowDTO struct {
	Name        string `json:"name" binding:"required,min=1,max=100"`
	Description string `json:"description" binding:"omitempty,max=500"`
}

// @title AREA Backend POC
// @version 1.0
// @description Documentation de la POC backend avec Go et Gin.
// @host localhost:8080
// @BasePath /

func main() {
	router := gin.Default()

	// GET /health
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "ok",
			"message": "Gin API is running",
		})
	})

	// POST /workflows
	router.POST("/workflows", createWorkflow)

	// Swagger
	router.GET("/swagger/*any", ginSwagger.WrapHandler(swaggerFiles.Handler))

	// Démarrage du serveur
	router.Run(":8080")
}

// @Summary Créer un workflow
// @Description Reçoit et valide les informations d'un workflow.
// @Tags Workflows
// @Accept json
// @Produce json
// @Param workflow body CreateWorkflowDTO true "Informations du workflow"
// @Success 201 {object} map[string]interface{}
// @Failure 400 {object} map[string]interface{}
// @Router /workflows [post]
func createWorkflow(c *gin.Context) {
	var workflow CreateWorkflowDTO

	// Récupération et validation du JSON
	if err := c.ShouldBindJSON(&workflow); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"statusCode": 400,
			"message":    err.Error(),
		})
		return
	}

	// Réponse JSON
	c.JSON(http.StatusCreated, gin.H{
		"message":  "Workflow reçu avec succès",
		"workflow": workflow,
	})
}