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
const { MemoryVectorStore } = require('langchain/vectorstores/memory');
const { RetrievalQAChain } = require('langchain/chains');
const fs = require('fs').promises;
const QRCode = require('qrcode');
const qrcode = require('qrcode-terminal');
const { Client, LocalAuth } = require('whatsapp-web.js');
const bodyParser = require('body-parser');

// Initialize Express app
const app = express();
const PORT = process.env.PORT || 3000;

// Conversation state management
const conversationStates = new Map();

// Queries group configuration - User needs to update this with actual group ID
const QUERIES_GROUP_ID = process.env.QUERIES_GROUP_ID || 'QUERIES_GROUP_ID_HERE';

// Helper function to forward message to Queries group
async function forwardToQueriesGroup(senderNumber, message, type, contactInfo = null) {
    try {
        if (!whatsappClient || !whatsappConnected) {
            console.log('⚠️ WhatsApp not connected, cannot forward to Queries group');
            return false;
        }
        
        // Try to get real phone number from contact info first
        let formattedNumber = senderNumber;
        let waLink = '';
        
        if (contactInfo && contactInfo.number) {
            // Use contact's actual phone number if available
            formattedNumber = '+' + contactInfo.number;
            waLink = `https://wa.me/${contactInfo.number}`;
        } else if (senderNumber.includes('@c.us')) {
            const numberOnly = senderNumber.split('@')[0];
            formattedNumber = '+' + numberOnly;
            waLink = `https://wa.me/${numberOnly}`;
        } else if (senderNumber.includes('@lid')) {
            // For @lid format, try to get pushname or show as WhatsApp User ID
            const idOnly = senderNumber.split('@')[0];
            const pushName = contactInfo?.pushname || contactInfo?.name || 'Unknown';
            formattedNumber = `${pushName} (WhatsApp Business User)`;
        }
        
        // Format the forwarded message with clickable reply link
        const formattedMessage = `📨 *New ${type} from Student*\n\n` +
            `📱 *Sender:* ${formattedNumber}\n` +
            (waLink ? `🔗 *Reply:* ${waLink}\n\n` : '\n') +
            `📋 *Message:*\n"${message}"\n\n` +
            `_Please respond to the student directly._`;
        
        // Send to Queries group
        await whatsappClient.sendMessage(QUERIES_GROUP_ID, formattedMessage);
        console.log(`✅ Forwarded ${type} to Queries group from ${formattedNumber}`);
        return true;
    } catch (error) {
        console.error(`❌ Error forwarding to Queries group:`, error.message);
        return false;
    }
}

// SRC Anonymous Questions Database
const srcQuestions = [
    {
        question: "What is the primary role of the Student Representative Council (SRC) at ZOU?",
        options: ["A) Academic tutoring", "B) Student advocacy and representation", "C) Campus security", "D) Financial management"],
        correct: "B"
    },
    {
        question: "How often are SRC elections typically held at Zimbabwe Open University?",
        options: ["A) Every semester", "B) Annually", "C) Every two years", "D) Every five years"],
        correct: "B"
    },
    {
        question: "Which of the following is NOT a typical SRC committee at ZOU?",
        options: ["A) Academic Affairs", "B) Sports and Recreation", "C) Campus Fashion", "D) Welfare and Gender"],
        correct: "C"
    },
    {
        question: "What is the main communication channel between SRC and students at ZOU?",
        options: ["A) Postal mail", "B) Official WhatsApp groups and email", "C) Telegram only", "D) Notice boards only"],
        correct: "B"
    },
    {
        question: "How can a student raise a grievance with the SRC at ZOU?",
        options: ["A) Through this chatbot or official SRC email", "B) By posting on social media", "C) By calling the Vice Chancellor", "D) Through a friend"],
        correct: "A"
    },
    {
        question: "What does the SRC do during orientation week at ZOU?",
        options: ["A) Conduct exams", "B) Welcome and guide new students", "C) Close the campus", "D) Suspend classes"],
        correct: "B"
    },
    {
        question: "Which SRC portfolio is responsible for student mental health and wellness?",
        options: ["A) Academic Affairs", "B) Sports", "C) Welfare and Counseling", "D) Finance"],
        correct: "C"
    },
    {
        question: "How does the SRC fund student activities and events at ZOU?",
        options: ["A) Through student subscriptions and university allocation", "B) Through bank loans", "C) Through donations only", "D) No funding available"],
        correct: "A"
    }
];

// Function to get random SRC question
function getRandomSRCQuestion() {
    const randomIndex = Math.floor(Math.random() * srcQuestions.length);
    const q = srcQuestions[randomIndex];
    return {
        text: `📚 *Anonymous SRC Question*:\n\n${q.question}\n\n${q.options.join('\n')}\n\n_Reply with A, B, C, or D_`,
        answer: q.correct,
        fullQuestion: q
    };
}

// Function to handle option responses
function handleOptionResponse(userId, optionValue, conversationState) {
    switch(optionValue) {
        case '1':
        case 'talk_to_src':
            conversationStates.set(userId, { step: 'src_message', awaiting: 'message' });
            return {
                text: '📞 *Talk to SRC*\n\nKindly submit your message and one of our SRC members will contact you shortly. Please type your message now:',
                options: [],
                type: 'text'
            };
            
        case '2':
        case 'help':
            return {
                text: '❓ *Help Center*\n\nAvailable commands:\n1️⃣ Talk to SRC - Connect with SRC representatives\n2️⃣ Help - View available commands\n3️⃣ Raise Issue - Report a problem\n4️⃣ Get Anonymous Question - Test your SRC knowledge\n6️⃣ End Chat - Close conversation',
                options: [],
                type: 'text'
            };
            
        case '3':
        case 'raise_issue':
            conversationStates.set(userId, { step: 'issue_report', awaiting: 'issue_details' });
            return {
                text: '📢 *Raise an Issue*\n\nPlease describe the issue you\'re facing in detail. Our SRC team will look into it:',
                options: [],
                type: 'text'
            };
            
        case 'retry':
            conversationStates.delete(userId);
            return {
                text: '🔄 Retrying connection... Please send your question again.',
                options: [],
                type: 'text'
            };
            
        case '4':
        case '5':
        case 'get_anonymous_question':
            const question = getRandomSRCQuestion();
            conversationStates.set(userId, { 
                step: 'answering_question', 
                awaiting: 'answer',
                correctAnswer: question.answer,
                question: question.fullQuestion
            });
            return {
                text: question.text,
                options: [],
                type: 'text'
            };
            
        case '6':
        case 'end_chat':
            conversationStates.delete(userId);
            return {
                text: '👋 Thank you for chatting with us! Feel free to come back anytime you need assistance.\n\n_ZOU Harare SRC_',
                options: [],
                type: 'text'
            };
            
        default:
            return null;
    }
}

// Function to handle conversation flow
async function handleConversationFlow(userId, message, conversationState, contactInfo = null) {
    if (!conversationState) return null;
    
    const { step, awaiting, correctAnswer, question } = conversationState;
    
    switch(step) {
        case 'src_message':
            if (awaiting === 'message') {
                // Forward to Queries group with contact info
                await forwardToQueriesGroup(userId, message, 'Talk to SRC', contactInfo);
                
                conversationStates.set(userId, { 
                    step: 'src_confirmation', 
                    awaiting: 'choice',
                    userMessage: message 
                });
                return {
                    text: `✅ *Thank you!*\n\nYour message has been received:\n"${message}"\n\nAn SRC member will contact you shortly.\n\n*Shall we proceed or end chat?*\n\n1️⃣ Continue chatting\n2️⃣ End chat`,
                    options: [
                        { id: '1', label: 'Continue', value: 'continue_chat' },
                        { id: '6', label: 'End Chat', value: 'end_chat' }
                    ],
                    type: 'options'
                };
            }
            break;
            
        case 'src_confirmation':
            if (message === '1' || message.toLowerCase().includes('continue')) {
                conversationStates.delete(userId);
                return {
                    text: '🔄 Great! How else can I help you today?',
                    options: [],
                    type: 'text'
                };
            } else if (message === '2' || message.toLowerCase().includes('end')) {
                conversationStates.delete(userId);
                return {
                    text: '👋 Thank you for reaching out! An SRC member will be in touch soon.\n\n_ZOU Harare SRC_',
                    options: [],
                    type: 'text'
                };
            }
            break;
            
        case 'issue_report':
            if (awaiting === 'issue_details') {
                // Forward to Queries group with contact info
                await forwardToQueriesGroup(userId, message, 'Issue Report', contactInfo);
                
                conversationStates.set(userId, { 
                    step: 'issue_confirmation', 
                    awaiting: 'choice',
                    issueDetails: message 
                });
                return {
                    text: `✅ *Issue Received*\n\nYour issue has been logged:\n"${message}"\n\nOur team will investigate and get back to you within 24-48 hours.\n\nWould you like to:\n1️⃣ Add more details\n2️⃣ End conversation`,
                    options: [
                        { id: '1', label: 'Add Details', value: 'add_details' },
                        { id: '6', label: 'End Chat', value: 'end_chat' }
                    ],
                    type: 'options'
                };
            }
            break;
            
        case 'issue_confirmation':
            if (message === '1' || message.toLowerCase().includes('add')) {
                conversationStates.set(userId, { 
                    step: 'issue_report', 
                    awaiting: 'issue_details' 
                });
                return {
                    text: '📝 Please provide additional details about your issue:',
                    options: [],
                    type: 'text'
                };
            } else if (message === '2' || message.toLowerCase().includes('end')) {
                conversationStates.delete(userId);
                return {
                    text: '👋 Thank you for reporting this issue. We\'ll look into it promptly!\n\n_ZOU Harare SRC_',
                    options: [],
                    type: 'text'
                };
            }
            break;
            
        case 'answering_question':
            if (awaiting === 'answer') {
                const userAnswer = message.toUpperCase().trim();
                const isCorrect = userAnswer === correctAnswer;
                
                let responseText = isCorrect 
                    ? `✅ *Correct!* Well done! 🎉\n\nYou really know your SRC stuff!`
                    : `❌ *Not quite!* The correct answer was *${correctAnswer}*.\n\nKeep learning about the SRC!`;
                
                responseText += `\n\nWould you like to:\n1️⃣ Try another question\n2️⃣ End chat`;
                
                conversationStates.set(userId, { 
                    step: 'question_confirmation', 
                    awaiting: 'choice' 
                });
                
                return {
                    text: responseText,
                    options: [
                        { id: '1', label: 'Another Question', value: 'get_anonymous_question' },
                        { id: '6', label: 'End Chat', value: 'end_chat' }
                    ],
                    type: 'options'
                };
            }
            break;
            
        case 'question_confirmation':
            if (message === '1' || message.toLowerCase().includes('another') || message.toLowerCase().includes('question')) {
                const newQuestion = getRandomSRCQuestion();
                conversationStates.set(userId, { 
                    step: 'answering_question', 
                    awaiting: 'answer',
                    correctAnswer: newQuestion.answer,
                    question: newQuestion.fullQuestion
                });
                return {
                    text: newQuestion.text,
                    options: [],
                    type: 'text'
                };
            } else if (message === '2' || message.toLowerCase().includes('end')) {
                conversationStates.delete(userId);
                return {
                    text: '👋 Thanks for testing your SRC knowledge! Come back anytime!\n\n_ZOU Harare SRC_',
                    options: [],
                    type: 'text'
                };
            }
            break;
    }
    
    return null;
}

// Middleware
app.use(express.json());
app.use(express.static('public'));
app.use(cors());
app.use(bodyParser.json());

// WhatsApp client initialization
let whatsappClient;
let whatsappConnected = false;

// QR Code generation endpoint
app.get('/qr', async (req, res) => {
    try {
        if (!whatsappConnected) {
            // Generate QR code for WhatsApp connection
            const qrCodeDataURL = await QRCode.toDataURL('https://wa.me/' + process.env.PHONE_NUMBER || 'your-phone-number');
            
            res.send(`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Connect to WhatsApp Bot</title>
                    <style>
                        body { font-family: Arial, sans-serif; text-align: center; padding: 50px; }
                        .qr-container { max-width: 400px; margin: 0 auto; }
                        .qr-code { width: 100%; height: auto; }
                        .instructions { margin-top: 20px; color: #666; }
                    </style>
                </head>
                <body>
                    <div class="qr-container">
                        <h1>Scan QR Code to Connect WhatsApp Bot</h1>
                        <img src="${qrCodeDataURL}" alt="QR Code" class="qr-code">
                        <p class="instructions">
                            1. Open WhatsApp on your phone<br>
                            2. Scan this QR code<br>
                            3. Start chatting with the bot!
                        </p>
                    </div>
                </body>
                </html>
            `);
        } else {
            res.send('WhatsApp bot is already connected');
        }
    } catch (error) {
        console.error('Error generating QR code:', error);
        res.status(500).send('Error generating QR code');
    }
});

// WhatsApp webhook endpoint
app.post('/webhook', async (req, res) => {
    try {
        const { message, from } = req.body;
        
        if (message && from) {
            console.log(`Received WhatsApp message from ${from}: ${message}`);
            
            const conversationState = conversationStates.get(from);
            
            // Check if user is in a conversation flow
            const flowResponse = await handleConversationFlow(from, message, conversationState);
            if (flowResponse) {
                let replyMessage = flowResponse.text;
                if (flowResponse.options && flowResponse.options.length > 0) {
                    replyMessage += `\n\n*Reply with the number of your choice:*\n`;
                    flowResponse.options.forEach((option, index) => {
                        replyMessage += `${option.id}. ${option.label}\n`;
                    });
                }
                
                if (whatsappClient && whatsappConnected) {
                    await whatsappClient.sendMessage(from, replyMessage);
                }
                return res.status(200).send('OK');
            }
            
            // Check if user selected an option (1-6)
            const optionValue = message.toString().trim();
            if (['1', '2', '3', '4', '5', '6'].includes(optionValue)) {
                const optionResponse = handleOptionResponse(from, optionValue, conversationState);
                if (optionResponse) {
                    let replyMessage = optionResponse.text;
                    if (optionResponse.options && optionResponse.options.length > 0) {
                        replyMessage += `\n\n*Reply with the number of your choice:*\n`;
                        optionResponse.options.forEach((option, index) => {
                            replyMessage += `${option.id}. ${option.label}\n`;
                        });
                    }
                    
                    if (whatsappClient && whatsappConnected) {
                        await whatsappClient.sendMessage(from, replyMessage);
                    }
                    return res.status(200).send('OK');
                }
            }
            
            // Process the message through our QA chain
            const response = await global.qaChain.invoke({ query: message });
            
            let replyMessage = response.text;
            
            // If response has options, format them for WhatsApp
            if (response.options && response.options.length > 0) {
                replyMessage += `\n\n*Please reply with the number of your choice:*\n\n`;
                response.options.forEach((option, index) => {
                    replyMessage += `${option.id}. ${option.label}\n`;
                });
            }
            
            // Send response back to WhatsApp
            if (whatsappClient && whatsappConnected) {
                await whatsappClient.sendMessage(from, replyMessage);
            }
            
            res.status(200).send('OK');
        } else {
            res.status(400).send('Invalid message format');
        }
    } catch (error) {
        console.error('Error in webhook:', error);
        res.status(500).send('Error processing message');
    }
});

// Initialize WhatsApp client
async function initializeWhatsApp() {
    try {
        console.log('📱 Setting up WhatsApp client...');
        
        whatsappClient = new Client({
            authStrategy: new LocalAuth({
                clientId: process.env.WHATSAPP_CLIENT_ID || 'default',
                dataPath: './.wwebjs_auth',
            }),
            puppeteer: {
                headless: true,
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--disable-gpu'
                ]
            }
        });

        // Add more event listeners for debugging
        whatsappClient.on('qr', (qr) => {
            console.log('\n' + '='.repeat(60));
            console.log('📷 SCAN QR CODE WITH WHATSAPP 📷');
            console.log('='.repeat(60));
            console.log('');
            
            // Display QR code in terminal using qrcode-terminal
            qrcode.generate(qr, { small: true }, function (qrcode) {
                console.log(qrcode);
            });
            
            console.log('');
            console.log('='.repeat(60));
            console.log('🌐 OR visit: http://localhost:3000/qr');
            console.log('='.repeat(60));
        });

        whatsappClient.on('ready', () => {
            console.log('\n✅ WhatsApp client is ready!');
            console.log('🔗 Bot is now connected and can receive messages!');
            whatsappConnected = true;
        });
        
        whatsappClient.on('auth_failure', (msg) => {
            console.error('❌ WhatsApp authentication failed:', msg);
        });
        
        whatsappClient.on('disconnected', (reason) => {
            console.log('⚠️ WhatsApp disconnected:', reason);
            whatsappConnected = false;
        });
        
        whatsappClient.on('loading_screen', (percent, message) => {
            console.log(`⏳ WhatsApp loading: ${percent}% - ${message}`);
        });

        whatsappClient.on('message', async (message) => {
            // Skip status broadcasts, empty messages, system messages, group messages, AND newsletters
            if (!message.body || 
                message.from === 'status@broadcast' || 
                message.type === 'e2e_notification' ||
                message.from.includes('broadcast') ||
                message.from.includes('@g.us') ||
                message.from.includes('@newsletter')) {
                return;
            }
            
            console.log(`Received message: ${message.body}`);
            console.log(`📍 FROM: ${message.from}`);
            
            // Try to get contact info for business accounts
            let contactInfo = null;
            try {
                const contact = await message.getContact();
                if (contact) {
                    contactInfo = {
                        number: contact.number,
                        pushname: contact.pushname,
                        name: contact.name
                    };
                    console.log(`📞 Contact Info:`, contactInfo);
                }
            } catch (e) {
                console.log('Could not get contact info');
            }
            
            const from = message.from;
            const conversationState = conversationStates.get(from);
            
            // Helper function to safely reply to messages
            async function safeReply(msg, text) {
                try {
                    await msg.reply(text);
                } catch (replyError) {
                    console.error('⚠️ Failed to reply:', replyError.message);
                    // Try alternative method - send message to chat directly
                    try {
                        const chat = await msg.getChat();
                        await chat.sendMessage(text);
                    } catch (chatError) {
                        console.error('⚠️ Failed to send to chat:', chatError.message);
                    }
                }
            }
            
            try {
                // Check if user is in a conversation flow
                const flowResponse = await handleConversationFlow(from, message.body, conversationState, contactInfo);
                if (flowResponse) {
                    let replyMessage = flowResponse.text;
                    if (flowResponse.options && flowResponse.options.length > 0) {
                        replyMessage += `\n\n*Reply with the number of your choice:*\n`;
                        flowResponse.options.forEach((option, index) => {
                            replyMessage += `${option.id}. ${option.label}\n`;
                        });
                    }
                    await safeReply(message, replyMessage);
                    return;
                }
                
                // Check if user selected an option (1-6)
                const optionValue = message.body.toString().trim();
                if (['1', '2', '3', '4', '5', '6'].includes(optionValue)) {
                    const optionResponse = handleOptionResponse(from, optionValue, conversationState);
                    if (optionResponse) {
                        let replyMessage = optionResponse.text;
                        if (optionResponse.options && optionResponse.options.length > 0) {
                            replyMessage += `\n\n*Reply with the number of your choice:*\n`;
                            optionResponse.options.forEach((option, index) => {
                                replyMessage += `${option.id}. ${option.label}\n`;
                            });
                        }
                        await safeReply(message, replyMessage);
                        return;
                    }
                }
                
                // Process message through QA chain
                const response = await global.qaChain.invoke({ query: message.body });
                
                // Check if response has options (error case)
                if (response.options && response.options.length > 0) {
                    // Format response with options as numbered list for WhatsApp
                    let formattedMessage = `${response.text}\n\n`;
                    formattedMessage += `*Please reply with the number of your choice:*\n\n`;
                    
                    response.options.forEach((option, index) => {
                        formattedMessage += `${option.id}. ${option.label}\n`;
                    });
                    
                    await safeReply(message, formattedMessage);
                } else {
                    // Regular text response
                    await safeReply(message, response.text);
                }
            } catch (error) {
                console.error('Error processing WhatsApp message:', error);
                try {
                    await safeReply(message, 'Sorry, I encountered an error. Please try again later.');
                } catch (e) {
                    console.error('Failed to send error message:', e.message);
                }
            }
        });

        console.log('🚀 Starting WhatsApp initialization...');
        
        // Add timeout to prevent hanging - 5 minutes to scan QR
        const initPromise = whatsappClient.initialize();
        const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => reject(new Error('WhatsApp initialization timeout - QR code expired, restart to get new QR')), 300000);
        });
        
        await Promise.race([initPromise, timeoutPromise]).catch(err => {
            console.error('⚠️', err.message);
            console.log('You can still use the web chat at http://localhost:3000');
        });
    } catch (error) {
        console.error('❌ Error initializing WhatsApp:', error.message);
        console.error('Stack:', error.stack);
        throw error;
    }
}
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
        const { message, isFirstMessage, userId } = req.body;
        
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

        const userIdentifier = userId || 'web_user';
        const conversationState = conversationStates.get(userIdentifier);
        
        // Check if user is in a conversation flow
        const flowResponse = await handleConversationFlow(userIdentifier, message, conversationState);
        if (flowResponse) {
            return res.json({ 
                reply: flowResponse.text,
                options: flowResponse.options || [],
                type: flowResponse.type || 'text',
                error: flowResponse.error || false
            });
        }
        
        // Check if user selected an option (1-6)
        const optionValue = message.toString().trim();
        if (['1', '2', '3', '4', '5', '6'].includes(optionValue)) {
            const optionResponse = handleOptionResponse(userIdentifier, optionValue, conversationState);
            if (optionResponse) {
                return res.json({ 
                    reply: optionResponse.text,
                    options: optionResponse.options || [],
                    type: optionResponse.type || 'text',
                    error: optionResponse.error || false
                });
            }
        }

        // Get response from the QA chain
        const response = await global.qaChain.invoke({ query: message });
        
        // Format the response
        let formattedResponse = response.text;
        formattedResponse = formattedResponse.replace(/(?<!^)(\d+\.\s+)/g, '\n$1');
        
        res.json({ 
            reply: formattedResponse,
            options: response.options || [],
            type: response.type || 'text',
            error: response.error || false
        });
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
})

// Initialize the QA chain
let qaChain;

// Helper function to format text for better readability
function formatResponseText(text) {
    // Break long paragraphs into smaller chunks
    let formatted = text;
    
    // Ensure proper spacing after periods
    formatted = formatted.replace(/\.([A-Z])/g, '. $1');
    
    // Add line breaks for better readability
    formatted = formatted.replace(/([.!?])\s+(?=[A-Z])/g, '$1\n\n');
    
    // Format bullet points properly
    formatted = formatted.replace(/[•·-]\s*/g, '• ');
    
    // Ensure numbered lists have proper spacing
    formatted = formatted.replace(/(\d+\.)\s*/g, '$1 ');
    
    // Remove excessive line breaks
    formatted = formatted.replace(/\n{3,}/g, '\n\n');
    
    // Ensure WhatsApp markdown for bold text is preserved
    formatted = formatted.replace(/\*([^*]+)\*/g, '*$1*');
    
    return formatted.trim();
}

// Helper function to summarize and clarify document content
function summarizeAndClarify(content, query) {
    // Remove redundant whitespace
    let cleaned = content.replace(/\s+/g, ' ').trim();
    
    // Split into sentences
    const sentences = cleaned.split(/[.!?]+/).filter(s => s.trim().length > 20);
    
    // Remove duplicate sentences
    const uniqueSentences = [...new Set(sentences)];
    
    // Take only the most relevant sentences (first 5-7 for clarity)
    const relevantSentences = uniqueSentences.slice(0, 7);
    
    // Join with proper punctuation
    let clarified = relevantSentences.join('. ') + '.';
    
    // Ensure the answer directly addresses the query
    if (clarified.length > 800) {
        clarified = clarified.substring(0, 800) + '...';
    }
    
    return clarified;
}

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

        // Create vector store - using a simple approach without embeddings for now
        console.log("Creating in-memory vector store...");
        
        // Common synonyms and related terms for better matching
        const synonymMap = {
            'enroll': ['register', 'signup', 'sign up', 'admission', 'join', 'apply'],
            'registration': ['enrollment', 'signup', 'sign up', 'admission', 'joining'],
            'fee': ['payment', 'cost', 'price', 'tuition', 'money', 'amount', 'charge'],
            'contact': ['reach', 'phone', 'email', 'call', 'talk', 'speak', 'get in touch'],
            'src': ['student representative council', 'representative', 'student council', 'council'],
            'exam': ['test', 'assessment', 'examination', 'quiz', 'paper'],
            'course': ['module', 'subject', 'class', 'program', 'study'],
            'help': ['assist', 'support', 'aid', 'guidance', 'information'],
            'issue': ['problem', 'complaint', 'concern', 'trouble', 'difficulty'],
            'deadline': ['due date', 'last date', 'closing date', 'time limit'],
            'document': ['paper', 'form', 'certificate', 'record', 'file'],
            'requirement': ['prerequisite', 'need', 'must have', 'eligibility', 'criteria']
        };
        
        // Greeting patterns
        const greetings = ['hi', 'hello', 'hey', 'good morning', 'good afternoon', 'good evening', 'howdy', 'greetings'];
        const farewells = ['bye', 'goodbye', 'see you', 'later', 'take care', 'cya','Thanks', 'Thank you', 'Danko', 'Thanko', 'zvaita'];
        
        // Helper function to expand query with synonyms
        function expandQuery(query) {
            const words = query.toLowerCase().split(/\s+/);
            const expanded = new Set(words);
            
            for (const word of words) {
                // Check if word matches any synonym key
                for (const [key, synonyms] of Object.entries(synonymMap)) {
                    if (word.includes(key) || key.includes(word)) {
                        synonyms.forEach(s => expanded.add(s));
                    }
                }
            }
            
            return Array.from(expanded);
        }
        
        // Helper function to check if query is a greeting
        function isGreeting(query) {
            const lower = query.toLowerCase();
            return greetings.some(g => lower.includes(g));
        }
        
        // Helper function to check if query is a farewell
        function isFarewell(query) {
            const lower = query.toLowerCase();
            return farewells.some(f => lower.includes(f));
        }
        
        // Create vector store - using a simple approach without embeddings
        console.log("Creating in-memory vector store...");
        
        // Simple mock vector store for local keyword search
        const vectorStore = {
            similaritySearch: async (query, k = 5) => {
                const lowerQuery = query.toLowerCase();
                const words = lowerQuery.split(/\s+/).filter(w => w.length > 3);
                
                return splitDocs
                    .map(doc => {
                        const content = doc.pageContent.toLowerCase();
                        let score = 0;
                        
                        // Exact phrase match
                        if (content.includes(lowerQuery)) score += 50;
                        
                        // Word matches
                        words.forEach(word => {
                            if (content.includes(word)) score += 10;
                        });
                        
                        return { doc, score };
                    })
                    .filter(item => item.score > 0)
                    .sort((a, b) => b.score - a.score)
                    .slice(0, k)
                    .map(item => item.doc);
            }
        };
        
        console.log("✅ Local keyword-based vector store created!");

        // Create LOCAL QA chain - NO API needed!
        console.log("Creating LOCAL QA chain (no API required)...");

        // Create a custom QA chain that works entirely offline
        global.qaChain = {
            invoke: async ({ query }) => {
                try {
                    const lowerQuery = query.toLowerCase().trim();
                    
                    // Handle greetings
                    if (isGreeting(query)) {
                        return {
                            text: `👋 *Hello there!* Welcome to ZOU Harare SRC Chatbot!

💬 *I'm here to help you with:* 
• SRC services and programs
• Enrollment and registration processes
• Fees and payment information
• Academic support resources
• Campus events and activities
• Student welfare and counseling

*What would you like to know today?* 😊

*Quick options:*
1️⃣ Talk to SRC
2️⃣ Help
3️⃣ Raise an issue
4️⃣ Take anonymous quiz
6️⃣ End chat`,
                            options: [
                                { id: '1', label: '💬 Talk to SRC', value: 'talk_to_src' },
                                { id: '2', label: '❓ Help', value: 'help' },
                                { id: '3', label: '📋 Raise an Issue', value: 'raise_issue' },
                                { id: '4', label: '🎯 Anonymous Question', value: 'get_anonymous_question' },
                                { id: '6', label: '👋 End Chat', value: 'end_chat' }
                            ],
                            type: 'options'
                        };
                    }
                    
                    // Handle farewells
                    if (isFarewell(query)) {
                        return {
                            text: `👋 *Goodbye!* Thank you for chatting with ZOU Harare SRC!

📌 *Remember:* You can always come back if you need:
• Help with university matters
• Information about courses
• Support with any issues
• General guidance

*Have a great day ahead!* 😊

*ZOU Harare SRC - Serving Students, Building Futures*`,
                            options: [],
                            type: 'text'
                        };
                    }
                    
                    // Get relevant documents using LOCAL KEYWORD SEARCH
                    let relevantDocs = await vectorStore.similaritySearch(query, 15); // Get more docs initially
                    
                    // SMART FILTERING: Filter and re-rank results based on query specificity
                    const queryLower = query.toLowerCase();
                    const queryWords = queryLower.split(/\s+/).filter(w => w.length > 3);
                    
                    // Extract key entities from query (faculty, department, program, etc.)
                    const keyEntities = [];
                    const entityPatterns = [
                        { pattern: /faculty\s+of\s+(\w+)/i, name: 'faculty' },
                        { pattern: /department\s+of\s+(\w+)/i, name: 'department' },
                        { pattern: /(technology|science|arts|commerce|education|law|medicine|engineering)/i, name: 'field' },
                        { pattern: /(bachelor|master|diploma|certificate|degree)/i, name: 'qualification' },
                        { pattern: /(undergraduate|postgraduate|part-time|full-time)/i, name: 'level' }
                    ];
                    
                    entityPatterns.forEach(({ pattern, name }) => {
                        const match = queryLower.match(pattern);
                        if (match) {
                            keyEntities.push({ type: name, value: match[1] || match[0] });
                        }
                    });
                    
                    // Score and filter documents
                    const scoredDocs = relevantDocs.map(doc => {
                        const content = doc.pageContent.toLowerCase();
                        let relevanceScore = 0;
                        let matches = [];
                        
                        // Check for exact phrase match (highest priority)
                        if (content.includes(queryLower)) {
                            relevanceScore += 20;
                            matches.push('exact');
                        }
                        
                        // Check for key entities in content
                        keyEntities.forEach(entity => {
                            const entityValue = entity.value.toLowerCase();
                            if (content.includes(entityValue)) {
                                relevanceScore += 15;
                                matches.push(entity.value);
                            }
                        });
                        
                        // Check for important query words
                        queryWords.forEach(word => {
                            if (content.includes(word)) {
                                relevanceScore += 2;
                            }
                        });
                        
                        // Penalize generic content when specific query
                        if (keyEntities.length > 0 && matches.length === 0) {
                            relevanceScore -= 10; // Penalize if no entity matches
                        }
                        
                        return { doc, score: relevanceScore, matches };
                    });
                    
                    // Sort by relevance and filter out low-scoring docs
                    scoredDocs.sort((a, b) => b.score - a.score);
                    
                    // Only keep highly relevant docs (score > 5)
                    const filteredDocs = scoredDocs.filter(item => item.score > 5).slice(0, 5);
                    
                    // If nothing is highly relevant, take top 3 from original
                    relevantDocs = filteredDocs.length > 0 
                        ? filteredDocs.map(item => item.doc) 
                        : relevantDocs.slice(0, 3);
                    
                    console.log(`🔍 Query: "${query}" | Entities: ${keyEntities.map(e => e.value).join(', ')} | Found ${relevantDocs.length} relevant documents`);
                    
                    if (relevantDocs.length === 0 || relevantDocs[0].pageContent.trim().length === 0) {
                        return {
                            text: `🤔 *I couldn't find specific information about that in my documents.*

💡 *But don't worry! Here's how I can still help:*

• Try rephrasing your question with different keywords
• Ask me about a related topic
• Connect directly with an SRC member for personalized assistance

*What would you like to do next?*`,
                            options: [
                                { id: '1', label: '💬 Talk to SRC', value: 'talk_to_src' },
                                { id: '2', label: '📋 Raise an Issue', value: 'raise_issue' },
                                { id: '4', label: '🎯 Try Anonymous Question', value: 'get_anonymous_question' },
                                { id: '6', label: '👋 End Chat', value: 'end_chat' }
                            ],
                            type: 'options'
                        };
                    }
                    
                    // Combine all relevant content - use full documents
                    let fullResponse = '';
                    
                    // Friendly intro based on what user asked
                    const friendlyIntros = keyEntities.length > 0 
                        ? [
                            `🎓 *Great question!* Let me share what I found about ${keyEntities.map(e => e.value).join(' & ')}:\n\n`,
                            `📚 *Excellent choice!* Here's the information about ${keyEntities.map(e => e.value).join(' & ')}:\n\n`,
                            `✨ *I'd be happy to help!* Here's what I know about ${keyEntities.map(e => e.value).join(' & ')}:\n\n`,
                            `🌟 *Thanks for asking!* Based on our records, here's information about ${keyEntities.map(e => e.value).join(' & ')}:\n\n`
                          ]
                        : [
                            `💡 *Here's what I found to help answer your question:*\n\n`,
                            `📖 *Let me share the relevant information with you:*\n\n`,
                            `🎯 *Based on your question, here's the information I found:*\n\n`,
                            `✅ *I've searched our documents and here's what I discovered:*\n\n`
                          ];
                    
                    fullResponse += friendlyIntros[Math.floor(Math.random() * friendlyIntros.length)];
                    
                    // Collect and organize all content
                    let allContent = [];
                    
                    for (let i = 0; i < relevantDocs.length; i++) {
                        const doc = relevantDocs[i];
                        let content = doc.pageContent.trim();
                        
                        // Clean up the content
                        content = content.replace(/\s+/g, ' ').trim();
                        
                        // Extract structured information
                        const paragraphs = content.split(/\n+/).filter(p => p.trim().length > 20);
                        
                        paragraphs.forEach(para => {
                            // Check if paragraph is relevant to query
                            const paraLower = para.toLowerCase();
                            const isRelevant = queryWords.some(word => paraLower.includes(word)) ||
                                              keyEntities.some(e => paraLower.includes(e.value.toLowerCase()));
                            
                            if (isRelevant || para.length > 50) {
                                allContent.push(para);
                            }
                        });
                    }
                    
                    // Remove duplicates and organize
                    const uniqueContent = [...new Set(allContent)];
                    
                    // Clarify and summarize the content for better readability
                    let summarizedContent = [];
                    for (let i = 0; i < Math.min(uniqueContent.length, 6); i++) {
                        let paragraph = uniqueContent[i];
                        
                        // Clean and clarify the paragraph
                        paragraph = paragraph.replace(/\s+/g, ' ').trim();
                        
                        // Add appropriate emojis based on content type
                        if (paragraph.toLowerCase().includes('duration')) {
                            paragraph = `⏱️ *Duration:* ${paragraph}`;
                        } else if (paragraph.toLowerCase().includes('entry') || paragraph.toLowerCase().includes('requirement')) {
                            paragraph = `📝 *Requirements:* ${paragraph}`;
                        } else if (paragraph.toLowerCase().includes('fee') || paragraph.toLowerCase().includes('cost')) {
                            paragraph = `💰 *Fees/Costs:* ${paragraph}`;
                        } else if (paragraph.toLowerCase().includes('contact') || paragraph.toLowerCase().includes('phone') || paragraph.toLowerCase().includes('email')) {
                            paragraph = `📞 *Contact Information:* ${paragraph}`;
                        } else if (paragraph.toLowerCase().includes('deadline') || paragraph.toLowerCase().includes('due')) {
                            paragraph = `⏰ *Deadline:* ${paragraph}`;
                        } else if (paragraph.toLowerCase().includes('important') || paragraph.toLowerCase().includes('note')) {
                            paragraph = `⚠️ *Important:* ${paragraph}`;
                        } else {
                            paragraph = `📌 ${paragraph}`;
                        }
                        
                        summarizedContent.push(paragraph);
                    }
                    
                    // Build the response with proper formatting
                    for (let i = 0; i < summarizedContent.length; i++) {
                        fullResponse += `${summarizedContent[i]}\n\n`;
                    }
                    
                    // Friendly closing based on content type
                    const friendlyClosings = keyEntities.length > 0
                        ? [
                            `🚀 *Ready to take the next step?* I can provide more details about any specific ${keyEntities.map(e => e.value).join(' or ')} program you're interested in.\n\n*What else would you like to know?* 😊`,
                            `💪 *I hope this information helps you make an informed decision!* Feel free to ask me about specific requirements, application deadlines, or any other details.\n\n*Is there anything specific you'd like me to clarify further?* 📚`,
                            `🎯 *I'm here to help you succeed!* If you need more details about any of these ${keyEntities.map(e => e.value).join(' or ')} programs, just let me know.\n\n*What other questions do you have?* ✨`
                          ]
                        : [
                            `💭 *I hope this answers your question!* Would you like me to explain any part in more detail?\n\n*Feel free to ask follow-up questions!* 😊`,
                            `📚 *Let me know if you need more information on this topic.* I'm happy to help clarify anything that might be unclear.\n\n*What else can I assist you with today?* 🤔`,
                            `✅ *I hope this information is helpful for you.* If you need more specific details or have additional questions, just ask!\n\n*Is there anything else I can help you with?* 👍`,
                            `🌟 *Thanks for reaching out to ZOU Harare SRC!* Don't hesitate to ask if you need more clarification on any of these points.\n\n*How else can I assist you?* 💫`
                          ];
                    
                    fullResponse += friendlyClosings[Math.floor(Math.random() * friendlyClosings.length)];
                    
                    // Final formatting for WhatsApp
                    fullResponse = formatResponseText(fullResponse);
                    
                    return { 
                        text: fullResponse,
                        options: [
                            { id: '1', label: '💬 Talk to SRC', value: 'talk_to_src' },
                            { id: '2', label: '📋 Raise an Issue', value: 'raise_issue' },
                            { id: '4', label: '🎯 Anonymous Question', value: 'get_anonymous_question' },
                            { id: '6', label: '👋 End Chat', value: 'end_chat' }
                        ],
                        type: 'options'
                    };
                    
                } catch (error) {
                    console.error('Error in local QA chain:', error.message);
                    
                    return { 
                        text: `😅 *Oops! I encountered a small technical hiccup.*

🔧 *Don't worry - I'm still here to help! Here's what you can do:*

• Try asking your question in a different way
• Break your question into smaller parts
• Connect with an SRC member for immediate assistance
• Report this issue so we can improve

*How would you like to proceed?*`,
                        options: [
                            { id: '1', label: '💬 Talk to SRC', value: 'talk_to_src' },
                            { id: '2', label: '📋 Raise an Issue', value: 'raise_issue' },
                            { id: '4', label: '🎯 Anonymous Question', value: 'get_anonymous_question' },
                            { id: '6', label: '👋 End Chat', value: 'end_chat' }
                        ],
                        type: 'options',
                        error: true
                    };
                }
            }
        };
        console.log("✅ Smart Local Document Chatbot is ready! (No API needed)");
        
    } catch (error) {
        console.error("❌ Error initializing the chatbot:", error);
        throw error;
    }
}

// Start server
app.listen(PORT, async () => {
    console.log(`Server is running on http://localhost:${PORT}`);
    console.log(`QR Code available at: http://localhost:${PORT}/qr`);
    
    try {
        console.log('Initializing QA chain...');
        await initializeChain();
        console.log('QA chain initialized successfully');
        
        // Start WhatsApp initialization in background (non-blocking)
        console.log('Starting WhatsApp client in background...');
        initializeWhatsApp().catch(err => {
            console.error('WhatsApp initialization error:', err.message);
        });
        
        console.log('✅ Bot is ready! WhatsApp connecting in background...');
    } catch (error) {
        console.error("Failed to initialize:");
        console.error('Error details:', {
            message: error.message,
            stack: error.stack,
            ...(error.response?.data && { responseData: error.response.data })
        });
    }
});