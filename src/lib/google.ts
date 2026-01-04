
const GOOGLE_API_KEY = "AIzaSyAuC6bZj7uQD67I8C_pVfcQ4eFHoDMfBmA";

// Helper function to delay execution
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Helper function to retry API calls with better error handling
async function retryApiCall<T>(
  apiCall: () => Promise<T>,
  maxRetries: number = 3,
  delayMs: number = 1000
): Promise<T> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await apiCall();
    } catch (error: any) {
      console.log(`Attempt ${attempt} failed:`, error.message);
      
      // If it's a 503 error (model overloaded), wait longer
      if (error.message.includes('503') || error.message.includes('overloaded')) {
        if (attempt === maxRetries) {
          throw new Error("Google AI service is currently overloaded. Please try again in a few minutes.");
        }
        // Wait longer for 503 errors
        await delay(delayMs * attempt * 2);
      } else {
        if (attempt === maxRetries) {
          throw error;
        }
        await delay(delayMs * attempt);
      }
    }
  }
  throw new Error("Max retries exceeded");
}

export async function transcribeAudio(audioBlob: Blob): Promise<string> {
  console.log("Starting audio transcription with Google API...");
  console.log("Audio blob size:", audioBlob.size, "type:", audioBlob.type);
  
  const makeTranscriptionCall = async () => {
    // Convert audio blob to base64
    const base64Audio = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = (reader.result as string).split(',')[1];
        resolve(base64);
      };
      reader.readAsDataURL(audioBlob);
    });

    // Map browser audio formats to Gemini supported formats
    let mimeType = audioBlob.type;
    if (mimeType.includes('webm')) {
      mimeType = 'audio/ogg'; // Gemini supports OGG which is similar to WebM
    } else if (mimeType.includes('mpeg')) {
      mimeType = 'audio/mp3';
    } else if (!['audio/wav', 'audio/mp3', 'audio/aiff', 'audio/aac', 'audio/ogg', 'audio/flac'].includes(mimeType)) {
      mimeType = 'audio/ogg'; // Default fallback
    }

    console.log("Using mime type:", mimeType);

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GOOGLE_API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [
            {
              text: "Please transcribe the following audio recording. Return only the transcribed text, nothing else."
            },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64Audio
              }
            }
          ]
        }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 2000
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Transcription API error:", errorText);
      throw new Error(`Transcription failed: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const result = await response.json();
    console.log("Transcription result:", result);
    
    if (!result.candidates || !result.candidates[0]?.content?.parts?.[0]?.text) {
      throw new Error("No transcription text in response");
    }
    
    return result.candidates[0].content.parts[0].text;
  };

  return retryApiCall(makeTranscriptionCall, 3, 2000);
}

export async function generateInterviewFeedback(question: string, answer: string): Promise<string> {
  console.log("Generating interview feedback with Google Gemini...");
  
  const makeFeedbackCall = async () => {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${GOOGLE_API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `You are an HR interviewer. Give quick, actionable feedback (2-3 sentences).

Question: "${question}"
Answer: "${answer}"

Feedback on clarity, relevance, and professionalism:`
          }]
        }],
        generationConfig: {
          maxOutputTokens: 200,
          temperature: 0.5,
          topP: 0.95,
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Feedback generation failed: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const result = await response.json();
    console.log("Feedback result:", result);
    
    if (!result.candidates?.[0]?.content?.parts?.[0]?.text) {
      throw new Error("No feedback text in response");
    }
    
    return result.candidates[0].content.parts[0].text;
  };

  return retryApiCall(makeFeedbackCall, 3, 2000);
}

export async function generateDSAProblem(difficulty: string): Promise<any> {
  console.log("Generating DSA problem with Google Gemini, difficulty:", difficulty);
  
  const makeProblemCall = async () => {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp:generateContent?key=${GOOGLE_API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: `Create a ${difficulty} DSA coding problem. Return only valid JSON, no markdown:

{
  "title": "Short problem name",
  "description": "Clear problem statement",
  "difficulty": "${difficulty}",
  "examples": [{"input": "example", "output": "result", "explanation": "why"}],
  "constraints": ["constraint 1", "constraint 2"],
  "hints": ["hint 1", "hint 2"]
}`
          }]
        }],
        generationConfig: {
          maxOutputTokens: 2000,
          temperature: 0.7,
          topP: 0.95,
        }
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Problem generation failed: ${response.status} ${response.statusText} - ${errorText}`);
    }

    const result = await response.json();
    console.log("Problem generation result:", result);
    
    // Check if we have valid content
    if (!result.candidates?.[0]?.content?.parts?.[0]?.text) {
      console.error("No text in API response. Response:", JSON.stringify(result, null, 2));
      throw new Error("API returned empty response. Please try again.");
    }
    
    try {
      let jsonText = result.candidates[0].content.parts[0].text;
      
      // Clean up the response - remove markdown code blocks if present
      jsonText = jsonText.replace(/```json\s*/, '').replace(/```\s*$/, '').trim();
      
      const parsed = JSON.parse(jsonText);
      console.log("Successfully parsed problem:", parsed.title);
      return parsed;
    } catch (parseError) {
      console.error("Failed to parse generated problem JSON:", parseError);
      console.error("Raw response text:", result.candidates[0].content.parts[0].text);
      // Return a fallback problem if JSON parsing fails
      return {
        title: `${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} Array Problem`,
        description: "Find the solution to this array-based problem using optimal time and space complexity.",
        difficulty: difficulty,
        examples: [
          {
            input: "arr = [1, 2, 3, 4, 5]",
            output: "result",
            explanation: "Process the array according to the problem requirements."
          }
        ],
        constraints: ["1 <= arr.length <= 1000", "Values are integers"],
        hints: ["Consider using two pointers", "Think about time complexity"]
      };
    }
  };

  return retryApiCall(makeProblemCall, 3, 2000);
}
