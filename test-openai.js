require('dotenv').config();
const { ChatOpenAI } = require('@langchain/openai');

async function testOpenAI() {
    try {
        console.log('Testing OpenAI API key...');
        
        const model = new ChatOpenAI({
            modelName: "gpt-3.5-turbo",
            temperature: 0.7,
        });
        
        console.log('Sending test message to OpenAI...');
        const response = await model.invoke("Say this is a test");
        
        console.log('\n✅ API Key is valid! Response:');
        console.log(response.content);
    } catch (error) {
        console.error('\n❌ Error testing OpenAI API:');
        console.error('Message:', error.message);
        
        if (error.response) {
            console.error('Status:', error.response.status);
            console.error('Data:', error.response.data);
        }
        
        if (error.code === 'ENOTFOUND') {
            console.error('\n⚠️  Network connection error. Please check your internet connection.');
        } else if (error.response?.status === 401) {
            console.error('\n⚠️  Invalid API key. Please check your OPENAI_API_KEY in the .env file.');
        }
    }
}

testOpenAI();
