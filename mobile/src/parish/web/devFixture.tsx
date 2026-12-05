import { useRef, type RefObject } from "react";
import { View } from "react-native";

import type { ViewRef } from "@/a11y";
import { Button, Screen, Text } from "@/components";
import { ParishWebView } from "@/parish/ParishWebView";
import { siteScope } from "@/parish/web/policy";
import { space } from "@/theme/tokens";

/**
 * Development only (DESIGN-1.1 §10.6): the parish web view's lock-down, checked on a device.
 * The page below is loaded as httpbin.org's, so the "parish's site" is httpbin.org.
 *
 * Never in a release build: the route (app/(tabs)/(parish)/web-fixture.tsx) requires this
 * module only when __DEV__, which Metro folds to false in a release bundle, so the module (and
 * its giving-provider and "Donate" test markup) is never bundled there.
 */
const FIXTURE = `<!doctype html>
<html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lock-down fixture</title>
<style>body{font:17px -apple-system,Roboto,sans-serif;margin:16px;line-height:1.5}a,button{display:block;margin:12px 0;font-size:17px}</style>
</head><body>
<h1>Lock-down fixture</h1>
<h2>Leaves the site</h2>
<a id="other" href="https://example.org/">Another site (opens outside)</a>
<a id="give" href="https://httpbin.org/anything/online-giving">The site's own giving page (outside)</a>
<a id="provider" href="https://www.givelify.com/donate/x">A giving provider (outside)</a>
<form id="paypal" method="post" action="https://www.paypal.com/donate">
  <input type="hidden" name="hosted_button_id" value="FIXTURE">
  <button type="submit">PayPal Donate (a POST form: this page opens outside)</button>
</form>
<a href="mailto:office@example.org">Email the office</a>
<a href="tel:+15555550100">Call the office</a>
<h2>Stays on the site</h2>
<a id="inside" href="https://httpbin.org/html">A page of the site (in place)</a>
<a id="blank" href="https://httpbin.org/html" target="_blank">A page of the site in a new window (in place)</a>
<a id="attachment" href="https://httpbin.org/response-headers?Content-Disposition=attachment%3B%20filename%3Dbulletin.pdf">A bulletin sent as an attachment (outside)</a>
<h2>An embed</h2>
<iframe title="Livestream" width="320" height="180" src="https://www.youtube.com/embed/M7lc1UVf-VE" allowfullscreen></iframe>
<iframe title="Giving widget" width="320" height="120" src="https://secure.givelify.com/widget"></iframe>
</body></html>`;

export function DevWebFixture() {
  const headingRef = useRef<ViewRef>(null);
  const scope = siteScope("https://httpbin.org/")!;
  return (
    <Screen
      title="Lock-down fixture"
      header="stack"
      scroll="fill"
      titleHidden
      headingRef={headingRef as RefObject<ViewRef | null>}
    >
      <View style={{ padding: space.gutter, gap: space.tight }}>
        <View ref={headingRef} accessible accessibilityRole="header">
          <Text variant="subsection">Lock-down fixture</Text>
        </View>
        <Button
          variant="secondary"
          label="Stall the JavaScript thread (1.5 s)"
          onPress={() => {
            const end = Date.now() + 1500;
            while (Date.now() < end) {
              // Busy on purpose: Android's 250 ms answer times out, so the post-check acts.
            }
          }}
        />
      </View>
      <ParishWebView
        parishName="Fixture Parish"
        startUrl="https://httpbin.org/"
        scope={scope}
        html={FIXTURE}
        onCantShow={() => undefined}
      />
    </Screen>
  );
}
