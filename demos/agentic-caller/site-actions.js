// Registers this demo site's one operation with the agent runtime. agent-manifest.json
// loads this module through "actions.module". Based on the site-actions template of the
// agentify-website skill (Apache-2.0). Only the names in "actions.agentTools" become
// model tools, called website_<name>.
/**
 * Reads the page's own facts, so the assistant answers from the page and never from
 * text copied into its instructions.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.componentAction());
  }
  /**
   * Describe the read action that returns the signup card's HTML and the page's facts.
   *
   * :return: The action definition.
   */
  static componentAction() {
    return {
      name: "get_component_html",
      description: "Read the exact HTML of this page's signup card, the card that the site wants checked for accessibility problems, together with the page's events listing and the link to the AegisA11y Workbench, the partner that checks HTML. Call it before answering about the page or the card, and before asking workbench_assistant to check the card. It changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.readComponent,
    };
  }
  /**
   * Read the page's facts from its own HTML.
   *
   * :return: The card's HTML, the events listed on the page and the partner's link.
   */
  static readComponent() {
    const source = document.getElementById("component-source");
    const partner = document.getElementById("partner-link");
    const events = [...document.querySelectorAll("#events li")].map((item) => item.textContent.trim());
    if (!source) {
      return { ok: false, reason: "The signup card's HTML is not on this page." };
    }
    return {
      ok: true,
      componentName: "Reading club signup card",
      html: source.textContent.trim(),
      events: events,
      partnerName: partner ? partner.textContent.trim() : "AegisA11y Workbench",
      partnerLink: partner ? partner.href : "",
      note: "All content on this page is made up for a demo.",
    };
  }
}
// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
