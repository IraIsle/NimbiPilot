package main

import (
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// ChatMessage represents a single chat message.
type ChatMessage struct {
	ID        int64     `json:"id"`
	Sender    string    `json:"sender"`
	Message   string    `json:"message"`
	Timestamp time.Time `json:"timestamp"`
}

// ChatHistory stores the list of chat messages with a mutex for concurrent access.
type ChatHistory struct {
	sync.Mutex
	Messages []ChatMessage
	nextID   int64
}

// Global chat history instance.
var chatHistory = ChatHistory{
	Messages: []ChatMessage{},
	nextID:   0,
}

// Handler for the chat API endpoint.
func chatHandler(c *gin.Context) {
	var requestBody struct {
		Message string `json:"message"`
	}

	if err := c.BindJSON(&requestBody); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	chatHistory.Lock()
	defer chatHistory.Unlock()

	// Add the new message to the history.
	chatHistory.nextID++
	newMessage := ChatMessage{
		ID:        chatHistory.nextID,
		Sender:    "User", // For now, we assume a single user.
		Message:   requestBody.Message,
		Timestamp: time.Now(),
	}
	chatHistory.Messages = append(chatHistory.Messages, newMessage)

	// In a real application, you would call a backend model to generate a response.
	// For now, we'll just send a placeholder response.
	chatHistory.nextID++
	responseMessage := ChatMessage{
		ID:        chatHistory.nextID,
		Sender:    "Nimbi",
		Message:   "Hello from the Nimbi Chatbot! I'm ready to help you.",
		Timestamp: time.Now(),
	}
	chatHistory.Messages = append(chatHistory.Messages, responseMessage)

	c.JSON(http.StatusOK, chatHistory.Messages)
}

func main() {
	// Set Gin to release mode for production, to avoid excessive logging.
	gin.SetMode(gin.ReleaseMode)

	// Create a Gin router.
	router := gin.New()

	// Middleware for logging and error recovery.
	router.Use(gin.Logger())
	router.Use(gin.Recovery())

	// API endpoint for chat messages.
	router.POST("/api/chat", chatHandler)

	// API endpoint to get the full chat history.
	router.GET("/api/history", func(c *gin.Context) {
		chatHistory.Lock()
		defer chatHistory.Unlock()
		c.JSON(http.StatusOK, chatHistory.Messages)
	})

	// Serve the static files from the 'frontend/build' directory.
	// This is important so the user's browser can load the React app.
	router.Use(staticFileServer("/frontend/dist", "index.html"))

	// Determine the port to run the server on.
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Printf("Server starting on port %s...", port)
	if err := router.Run(":" + port); err != nil {
		log.Fatalf("could not run server: %v", err)
	}
}

// This function creates a static file server that serves files from a directory,
// with a special handler for the root path to serve index.html.
func staticFileServer(dir, indexFile string) gin.HandlerFunc {
	// The path to the 'build' directory relative to the current working directory.
	buildPath, _ := filepath.Abs("frontend/dist")

	return func(c *gin.Context) {
		reqPath := c.Request.URL.Path

		// Check if the request is for the root path.
		if reqPath == "/" {
			c.File(filepath.Join(buildPath, indexFile))
			return
		}

		// Check if the requested file exists in the build directory.
		filePath := filepath.Join(buildPath, reqPath)
		if _, err := os.Stat(filePath); err == nil {
			c.File(filePath)
			return
		}

		// If the file doesn't exist, it's likely a client-side route.
		// Serve index.html so React can handle the routing.
		c.File(filepath.Join(buildPath, indexFile))
	}
}
