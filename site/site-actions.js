// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>. Every action wraps a
// method of the page object in app.js, so the assistant and the page's own forms follow
// one set of rules. Refusals come back as {ok: false, reason, field}; a throw is "unknown".
import { App } from "./app.js";

class SiteActions {
  static async registerActions(actions) {
    // Restaurant ids are validated by the page operations, not by an enum: 306 ids in
    // four schemas would add about 20,000 characters to every model call.
    await App.load();
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.searchAction());
    actions.register(SiteActions.lookupAction());
    actions.register(SiteActions.getRestaurantAction());
    actions.register(SiteActions.staffQueueAction());
    actions.register(SiteActions.showRestaurantAction());
    actions.register(SiteActions.requestTableAction());
    actions.register(SiteActions.pickupOrderAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read today's date and time, what the catalogue holds (how many restaurants have photos, the award and country counts, the search mode), the restaurant open on the page, the latest search results, the staff queue counts and the list of what this site cannot do. Call it first in a conversation and again in any turn that needs the date or the open restaurant: the visitor can also use the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static searchAction() {
    return {
      name: "search_restaurants",
      description: "Search the restaurants that have photos by meaning: a mood, a dish, a cuisine, a city or a style, with optional award, country and cuisine filters. Returns ranked results with id, name, location, award, cuisine, price band, a short description and how each matched (dense, keywords or both). Call it for any 'find me' or 'where can I' question. It changes only the results panel.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["query"],
        properties: {
          query: { type: "string", minLength: 0, maxLength: 200, description: "The visitor's wish in plain words, such as 'quiet omakase counter' or 'vegetarian tasting menu'. May be empty when a filter is given." },
          award: { type: "string", enum: ["3 Stars", "2 Stars", "1 Star", "Bib Gourmand", "Selected Restaurants"], description: "Only restaurants with this award." },
          country: { type: "string", maxLength: 60, description: "Only restaurants whose location ends with this country, such as 'France' or 'USA'." },
          cuisine: { type: "string", maxLength: 60, description: "Only restaurants whose cuisine contains this word, such as 'Japanese'." },
          limit: { type: "integer", minimum: 1, maximum: 25, default: 10, description: "How many results to return." },
        },
      },
      execute: (args) => App.page.searchRestaurants(args.query, { award: args.award, country: args.country, cuisine: args.cuisine }, args.limit ?? 10),
    };
  }

  static lookupAction() {
    return {
      name: "lookup_restaurant",
      description: "Look a restaurant up by name, optionally narrowed by city or country, across all 18,113 restaurants in the guide index, including those without photos. Returns id, name, location, award, cuisine and whether it has photos (and so a detail page here). Call it when the visitor names a restaurant or asks whether a place is in the guide. For anything about a place without photos, give only these fields.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["name"],
        properties: {
          name: { type: "string", minLength: 2, maxLength: 100, description: "Part of the restaurant's name, as the visitor said it." },
          location: { type: "string", maxLength: 80, description: "A city or country to narrow the matches." },
          limit: { type: "integer", minimum: 1, maximum: 25, default: 10, description: "How many matches to return." },
        },
      },
      execute: (args) => App.page.lookupRestaurant(args.name, args.location ?? "", args.limit ?? 10),
    };
  }

  static getRestaurantAction() {
    return {
      name: "get_restaurant",
      description: "Read one featured restaurant in full: address, phone, website, guide page, award, cuisine, price band, facilities, the guide's description, the saved notes (menus, chef, hours where the notes have them) and its photo paths. Call it with an id from website_search_restaurants or website_lookup_restaurant before answering details about that place. Answer only from what it returns.",
      effect: "read",
      inputSchema: { type: "object", additionalProperties: false, required: ["id"], properties: { id: { type: "string", description: "The restaurant id from a search or lookup result." } } },
      execute: (args) => App.page.getRestaurant(args.id),
    };
  }

  static staffQueueAction() {
    return {
      name: "get_staff_queue",
      description: "Read the staff fulfilment queue of this browser: every table request and pickup order placed on this page, with its code, deadline, minutes left and whether it is done. Call it when the visitor asks about a request or order they made here. The queue is a demonstration that lives in this browser only.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getStaffQueue(),
    };
  }

  static showRestaurantAction() {
    return {
      name: "show_restaurant",
      description: "Open one featured restaurant's detail panel on the page, with its photos, facts and the request and order forms. Call it only when the visitor asks to see or open a place, with an id from a search or lookup result. The visitor can close it on the page.",
      effect: "write",
      inputSchema: { type: "object", additionalProperties: false, required: ["id"], properties: { id: { type: "string", description: "The restaurant id from a search or lookup result." } } },
      execute: (args) => App.page.showRestaurant(args.id),
    };
  }

  static requestTableAction() {
    return {
      name: "request_table",
      description: "Send a table request for a featured restaurant to this site's staff panel. It is a demonstration: it reaches no restaurant and confirms nothing. First ask the visitor for the date, the time, the number of guests and the name, and offer to take a phone or e-mail and a note. In the turn you call it, first call website_get_site_state for today's date and wait for it, since results from earlier turns are not kept. The browser asks the visitor to confirm. The site refuses a past date, more than 180 days ahead, a party over 12, or a malformed date or time. Returns a receipt with a code.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id", "date", "time", "party", "name"],
        properties: {
          id: { type: "string", description: "The restaurant id from a search or lookup result." },
          date: { type: "string", format: "date", description: "The date as YYYY-MM-DD, today or later, within 180 days." },
          time: { type: "string", minLength: 5, maxLength: 5, description: "The time as HH:MM, 24-hour." },
          party: { type: "integer", minimum: 1, maximum: 12, description: "Number of guests, 1 to 12." },
          name: { type: "string", minLength: 2, maxLength: 80, description: "The name the table is for, as the visitor gave it." },
          contact: { type: "string", maxLength: 80, description: "A phone number or e-mail the visitor gave, if any." },
          note: { type: "string", maxLength: 300, description: "Anything the visitor wants the restaurant to know, if any." },
        },
      },
      execute: (args) => App.page.requestTable(args),
    };
  }

  static pickupOrderAction() {
    return {
      name: "place_pickup_order",
      description: "Place a pickup order at a featured restaurant on this site's staff panel, where it appears with a ready-by countdown. It is a demonstration: it reaches no restaurant and takes no payment. First ask the visitor what they want in their own words, when it should be ready (15 to 240 minutes from now) and the name, and offer to take a phone number. There are no menus or prices here, so never quote a price. The browser asks the visitor to confirm. Returns a receipt with a code and the ready-by time.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id", "items", "ready_in_minutes", "name"],
        properties: {
          id: { type: "string", description: "The restaurant id from a search or lookup result." },
          items: { type: "string", minLength: 3, maxLength: 400, description: "What to order, in the visitor's words." },
          ready_in_minutes: { type: "integer", minimum: 15, maximum: 240, description: "Minutes from now until pickup, 15 to 240." },
          name: { type: "string", minLength: 2, maxLength: 80, description: "The name for the order." },
          phone: { type: "string", maxLength: 40, description: "A phone number the visitor gave, if any; at least 7 digits." },
        },
      },
      execute: (args) => App.page.placePickupOrder(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
