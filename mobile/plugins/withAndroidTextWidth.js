// Keeps the end of a text on the screen on Android 15 and later.
//
// Android 15 lays a TextView's lines out by the outline of their letters for every app that
// targets it ("use bounds for width"): a letter reaching past its own advance, as Cormorant's
// do, makes the line a little wider. React Native measures a text by its advances and gives
// the view exactly that width, so the last word went to a second line that has no height:
// Profile's "Account management" was drawn as "Account" (1.4's device check; the screen reader
// still read it whole). With the attribute off the view lays its text out as it was measured.
// The fields follow the same rule: a field that grows is measured the same way.
const { withAndroidStyles } = require("expo/config-plugins");

const TEXT = "ViaFideiText";
const FIELD = "ViaFideiTextField";

/** A style that is its parent with the attribute off (known from Android 15, API 35). */
function style(name, parent) {
  return {
    $: { name, parent },
    item: [{ $: { name: "android:useBoundsForWidth", "tools:targetApi": "35" }, _: "false" }],
  };
}

/** Every text and field of the app's theme laid out by its advances, once. */
function setTextWidth(styles) {
  const resources = styles.resources;
  resources.$ = { ...resources.$, "xmlns:tools": "http://schemas.android.com/tools" };
  const all = resources.style ?? [];
  const theme = all.find((s) => s.$.name === "AppTheme");
  if (!theme) throw new Error("withAndroidTextWidth: no AppTheme in styles.xml");
  const items = { "android:textViewStyle": TEXT, editTextStyle: FIELD };
  theme.item = [
    ...(theme.item ?? []).filter((item) => !(item.$.name in items)),
    ...Object.entries(items).map(([name, to]) => ({ $: { name }, _: `@style/${to}` })),
  ];
  resources.style = [
    ...all.filter((s) => s.$.name !== TEXT && s.$.name !== FIELD),
    style(TEXT, "@android:style/Widget.Material.TextView"),
    style(FIELD, "Widget.AppCompat.EditText"),
  ];
  return styles;
}

module.exports = function withAndroidTextWidth(config) {
  return withAndroidStyles(config, (mod) => {
    mod.modResults = setTextWidth(mod.modResults);
    return mod;
  });
};

module.exports.setTextWidth = setTextWidth;
