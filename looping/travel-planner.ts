import { CohereClientV2 } from "cohere-ai";
import { ChatMessageV2, V2ChatResponse, ToolV2 } from "cohere-ai/api";
import dotenv from "dotenv";
import * as readline from "readline";
import {
  Flight,
  Hotel,
  Restaurant,
  Attraction,
  IsPlanned,
  TripStepArgs,
  GetFlightsArgs,
  GetHotelsArgs,
  GetAttractionsArgs,
  GetRestaurantsArgs,
  IsTripPlannedArgs
} from "./models/travel-planner-model";
import { flights, hotels, restaurants, attractions } from "../assets/travel-planner-mocks";
import { BLUE, GREEN, RED, RESET, YELLOW } from "../helpers/color-codes";
import { getAssistantResponseContent, getToolsMessage } from "../helpers/client-message-mapper";

dotenv.config({ path: ".env.local" });

const cohere = new CohereClientV2({
    token: process.env.COHERE_API_KEY
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function logWithColor(message: string, color: string = YELLOW) {
  console.log(color + message + RESET);
}

function logStep(step: string) {
  console.log(YELLOW + step + RESET);
}

function logAIResponse(content: string) {
  if (content) {
    console.log(GREEN + "AI: " + RESET + content);
  }
}

function logError(error: unknown) {
  if (error instanceof Error) {
    console.error(RED + "Error: " + RESET + error.message);
  } else {
    console.error(RED + "Error: " + RESET + "An unknown error occurred");
  }
}


async function main() {
  const planTripTools: ToolV2[] = [
    {
      type: "function",
      function: {
        name: "planTrip",
        description: "Plan a trip based on destination, budget, and trip length",
        parameters: {
          type: "object",
          properties: {
            destination: { type: "string", description: "City, Country (Example: London, UK)" },
            budget: { type: "number", description: "Trip budget in USD" },
            tripLength: { type: "number", description: "Trip length in days" }
          },
          required: ["destination", "budget", "tripLength"]
        }
      }
    }
  ];

  const askQuestion = (query: string): Promise<string> => {
    return new Promise((resolve) => rl.question(query, resolve));
  };

  console.log("Welcome to the AI Travel Planner! Type 'exit' to quit.");

  let conversationHistory: ChatMessageV2[] = [
    {
      role: "system",
      content: `You are a travel planner assistant. Gather the destination, budget (in USD), and trip length (in days) from the user. Once you have all this information, use the planTrip function to create a travel plan. If any information is missing, ask the user for it.`
    }
  ];

  while (true) {
    const userInput = await askQuestion("You: ");
    if (userInput.toLowerCase() === "exit") break;

    conversationHistory.push({ role: "user", content: userInput });

    try {
      logStep("Sending request to Cohere AI...");

      const response = await cohere.chat({
        model: "command-a-03-2025",
        messages: conversationHistory,
        tools: planTripTools
      });

      const message = response.message;

      if (message.toolCalls) {
        logAIResponse(message.toolPlan);

        conversationHistory.push({
          role: "assistant",
          content: message.content,
          toolCalls: message.toolCalls
        });

        for (const toolCall of message.toolCalls) {
          const args = JSON.parse(toolCall.function.arguments);

          const result = await planTripInDetails(args.destination, args.budget, args.tripLength);

          logAIResponse(result);

          const toolMessage = getToolsMessage(result, toolCall.id);
          conversationHistory.push(toolMessage);
        }

        const finalMainResponse: V2ChatResponse = await cohere.chat({
          model: "command-a-03-2025",
          messages: conversationHistory
        });

        logWithColor(`Trip is successfully planned!`, BLUE);

        const content = getAssistantResponseContent(finalMainResponse.message);
        logAIResponse(content);

      } else {
        const content = getAssistantResponseContent(message);
        logAIResponse(content);
        conversationHistory.push(message);
      }
    } catch (error: unknown) {
        logError(error);
    }
  }

  rl.close();
}

async function getTripStep(functionName: string, args: TripStepArgs):
  Promise<Flight[] | Hotel[] | Attraction[] | Restaurant[] | IsPlanned> {

  logWithColor(`Executing function ${functionName}`, YELLOW);

  switch (functionName) {
    case "getFlights": {
      const { arrivalLocation } = args as GetFlightsArgs;
      return flights.filter((flight: Flight) => flight.arrivalLocation === arrivalLocation);
    }
    case "getHotels": {
      const { location } = args as GetHotelsArgs;
      return hotels.filter((hotel: Hotel) => hotel.location === location);
    }
    case "getAttractions": {
      const { location } = args as GetAttractionsArgs;
      return attractions.filter((attraction: Attraction) => attraction.location === location);
    }
    case "getRestaurants": {
      const { location } = args as GetRestaurantsArgs;
      return restaurants.filter((restaurant) => restaurant.location === location);
    }
    case "isTripPlanned": {
      const { isPlanned, finalItinerary } = args as IsTripPlannedArgs;
      return { isPlanned, finalItinerary };
    }
  }
}

async function planTripInDetails(destination: string, budget: number, tripLength: number): Promise<string> {
  const tripStepTools: ToolV2[] = [
    {
      type: "function",
      function: {
        name: "getFlights",
        description: "Get flights to a destination",
        parameters: {
          type: "object",
          properties: {
            arrivalLocation: { type: "string", description: "City, Country (Example: New York, USA)" }          
          },
          required: ["arrivalLocation"]
        }
      }
    },
    {
        type: "function",
        function: {
          name: "getHotels",
          description: "Get hotels in a location",
          parameters: {
            type: "object",
            properties: {
              location: { type: "string", description: "City, Country (Example: New York, USA)" }
            },
            required: ["location"]
          }
        }
    },
    {
      type: "function",
      function: {
        name: "getAttractions",
        description: "Get attractions in a location",
        parameters: {
          type: "object",
          properties: {
            location: { type: "string", description: "City, Country (Example: New York, USA)" }
          },
          required: ["location"]
        }
      }
    },
    {
      type: "function",
      function: {
        name: "getRestaurants",
        description: "Get restaurants in a location",
        parameters: {
          type: "object",
          properties: {
            location: { type: "string", description: "City, Country (Example: New York, USA)" }
          },
          required: ["location"]
        }
      }
    },
    {
        type: "function",
        function: {
          name: "isTripPlanned",
          description: "Check if the trip is fully planned (including being within budget). Include a simple financial breakdown of the trip at the end of the final itinerary.",
          parameters: {
            type: "object",
            properties: {
              isPlanned: { type: "boolean", description: "Whether the trip is fully planned" },
              finalItinerary: { type: "string", description: "The final itinerary of the trip" }
            },
            required: ["isPlanned", "finalItinerary"]
          }
        }
    }
  ];

  logWithColor(`Planning trip to ${destination} for ${tripLength} days with budget $${budget}`, YELLOW);

  const systemPrompt = `You are planning a trip to ${destination} with a budget of $${budget}.
        Use the getFlights function to search for flights with prices in the location, getHotels function to find hotels with rates, getAttractions function to find attractions, getRestaurants - to find restaurants in the location.
        Multiply the hotel price per night by the trip length to get total accommodation cost; add flight, attractions and restaurants costs to total accommodation costs for each combination.
        Analyze the combined costs of different flight+hotel+restaurants+attractions combinations and determine which combinations fall within the specified budget.
        Then use the isTripPlanned function to check if the trip is fully planned (including being within budget). Include a simple financial breakdown of the trip at the end of the final itinerary.`;

  let tripStepsConversationHistory: ChatMessageV2[] = [    
    { role: "system", content: systemPrompt },
    { role: "user", content: `arrival location: ${destination}, ${tripLength} days, budget: $${budget}` }
  ];

  const MAX_ITERATIONS = 5;
  let iterations = 0;

  while (iterations < MAX_ITERATIONS) {
    logWithColor(`Iteration ${iterations + 1}/${MAX_ITERATIONS}`, YELLOW);

    const response = await cohere.chat({
      model: "command-a-03-2025",
      messages: tripStepsConversationHistory,
      tools: tripStepTools
    });

    if (response.message.toolCalls) {
      logAIResponse(response.message.toolPlan);

      tripStepsConversationHistory.push(response.message);

      for (const toolCall of response.message.toolCalls) {
        const args = JSON.parse(toolCall.function.arguments);
        const funcName = toolCall.function.name;

        const result = await getTripStep(funcName, args);

        const toolMessage = getToolsMessage(JSON.stringify(result), toolCall.id);
        tripStepsConversationHistory.push(toolMessage);
        
        if (funcName === "isTripPlanned" && (result as IsPlanned).isPlanned) {
            const finalResponse: V2ChatResponse = await cohere.chat({
                model: "command-a-03-2025",
                messages: tripStepsConversationHistory
            });

            return getAssistantResponseContent(finalResponse.message);            
        }
      }
    
    } else {
      tripStepsConversationHistory.push(response.message);      
    }

    iterations++;
  }

  return "Failed to generate a complete trip plan within the maximum number of iterations.";
}

main();
