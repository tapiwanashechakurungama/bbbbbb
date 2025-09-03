// index.js
require('dotenv').config();
const express = require('express');
const path = require('path');
const cors = require('cors');
const { DirectoryLoader } = require('langchain/document_loaders/fs/directory');
const { PDFLoader } = require('@langchain/community/document_loaders/fs/pdf');
const { TextLoader } = require('langchain/document_loaders/fs/text');
const { DocxLoader } = require('@langchain/community/document_loaders/fs/docx');
const { RecursiveCharacterTextSplitter } = require('langchain/text_splitter');
const { OpenAIEmbeddings } = require('@langchain/openai');
const { MemoryVectorStore } = require('langchain/vectorstores/memory');
const { ChatOpenAI } = require('@langchain/openai');
const { RetrievalQAChain } = require('langchain/chains');
const fs = require('fs').promises;

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static('public'));
app.use(cors());

// Serve the main HTML file
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Helper function to load DOCX files (using mammoth)
const loadDocx = async (filePath) => {
  // We dynamically import mammoth inside the function
  const mammoth = await import('mammoth');
  const { value } = await mammoth.extractRawText({ path: filePath });
  return [{ pageContent: value }];
};

// Chat endpoint
app.post('/chat', async (req, res) => {
    try {
        const { message, isFirstMessage } = req.body;
        
        if (!message) {
            return res.status(400).json({ error: 'Message is required' });
        }

        // Initialize the chain if it doesn't exist
        if (!global.qaChain) {
            await initializeChain();
        }

        // If it's the first message, don't process it with the QA chain
        if (isFirstMessage) {
            return res.json({ reply: "" });
        }

        // Get response from the QA chain
        const response = await global.qaChain.invoke({ query: message });
        
        res.json({ reply: response.text });
    } catch (error) {
        console.error('Error in chat endpoint:', {
            message: error.message,
            stack: error.stack,
            ...(error.response?.data && { responseData: error.response.data })
        });
        res.status(500).json({ 
            error: 'Internal server error',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// Initialize the QA chain
let qaChain;

async function initializeChain() {
    if (global.qaChain) return;
    
    try {
        console.log("🤖 Starting Document Chatbot Setup...");
        
        // Load and process documents
        console.log("Loading documents...");
        const loader = new DirectoryLoader(
            "./docs",
            {
                ".pdf": (path) => new PDFLoader(path),
                ".txt": (path) => new TextLoader(path),
                ".docx": (path) => ({
                    load: async () => {
                        try {
                            const mammoth = await import('mammoth');
                            const { value } = await mammoth.extractRawText({ path });
                            return value ? [{ pageContent: value, metadata: { source: path } }] : [];
                        } catch (error) {
                            console.warn(`Error processing ${path}:`, error.message);
                            return [];
                        }
                    }
                }),
            }
        );

        // Load and filter documents
        const loadedDocs = await loader.load();
        const validDocs = loadedDocs.filter(doc => 
            doc && 
            doc.pageContent && 
            typeof doc.pageContent === 'string' && 
            doc.pageContent.trim().length > 0
        );
        
        console.log(`📄 Loaded ${validDocs.length} valid document pages.`);

        if (validDocs.length === 0) {
            throw new Error('No valid text content found in documents');
        }

        // Process documents in smaller batches
        const processDocument = async (doc) => {
            try {
                const textSplitter = new RecursiveCharacterTextSplitter({
                    chunkSize: 1000,
                    chunkOverlap: 200,
                });
                
                return await textSplitter.createDocuments(
                    [doc.pageContent],
                    [],
                    {
                        chunkHeader: `SOURCE: ${doc.metadata?.source || 'unknown'}\n\n`,
                        appendChunkOverlapHeader: true,
                    }
                );
            } catch (error) {
                console.warn(`Error processing document ${doc.metadata?.source || 'unknown'}:`, error.message);
                return [];
            }
        };

        // Process all documents
        const splitDocs = [];
        for (const doc of validDocs) {
            const chunks = await processDocument(doc);
            splitDocs.push(...chunks);
        }
        
        if (splitDocs.length === 0) {
            throw new Error('No valid text chunks could be created from the documents');
        }

        console.log(`📑 Split into ${splitDocs.length} chunks.`);

        // Create vector store
        console.log("Creating in-memory vector store...");
        const vectorStore = await MemoryVectorStore.fromDocuments(
            splitDocs,
            new OpenAIEmbeddings()
        );
        
        console.log("✅ Vector store created successfully!");

        // Create QA chain
        console.log("Creating QA chain...");
        const model = new ChatOpenAI({
            modelName: "gpt-3.5-turbo",
            temperature: 0.7,
        });

        global.qaChain = RetrievalQAChain.fromLLM(model, vectorStore.asRetriever());
        console.log("✅ Document Chatbot is ready!");
        
    } catch (error) {
        console.error("❌ Error initializing the chatbot:", error);
        throw error;
    }
}

// Start the server
app.listen(PORT, async () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    try {
        console.log('Initializing QA chain...');
        await initializeChain();
        console.log('QA chain initialized successfully');
    } catch (error) {
        console.error("Failed to initialize the QA chain:");
        console.error('Error details:', {
            message: error.message,
            stack: error.stack,
            ...(error.response?.data && { responseData: error.response.data })
        });
        console.log('Make sure your .env file has a valid OPENAI_API_KEY');
    }
});