![Up to date as of 6.1.0](https://img.shields.io/static/v1?label=dnd5e&message=6.1.0&color=informational)

The D&D system provides several new CSS classes for formatting text. These styles can be applied to any text field by using the menu options under the "Custom" menu or by editing the Source HTML </> and following the examples below.

![Custom Blocks Menu](https://raw.githubusercontent.com/foundryvtt/dnd5e/publish-wiki/wiki/images/styles/custom-blocks-menu.jpg)

## Advice and Quest Blocks
The `fvtt advice` and `fvtt quest` classes share the same format, displaying an image on the left with accompanying text in a boxed layout on the right.
Specify the image using the img src attribute within the figure block and the text within the article block.

```html
<div class="fvtt advice">
    <figure class="icon">
        <img src="icons/equipment/chest/robe-layered-red.webp" class="round">
    </figure>
    <article>
        <h4>Casting in Armor</h4>
        <p>Because of the mental focus and precise gestures required for spellcasting, you must be proficient with the armor you are wearing to cast a spell. You are otherwise too distracted and physically hampered by your armor for spellcasting.</p>
    </article>
</div>
```

![Advice Block](https://raw.githubusercontent.com/foundryvtt/dnd5e/publish-wiki/wiki/images/styles/fvttadvice.png)

## Narrative
The `fvtt narrative` class creates a text box for read-aloud text.

```html
<div class="fvtt narrative">
    <p>The horses’ saddlebags have been looted. An empty leather map case lies nearby.</p>
</div>
```

![Narrative Block](https://raw.githubusercontent.com/foundryvtt/dnd5e/publish-wiki/wiki/images/styles/fvttnarrative.png)

## Notable
The `notable` class is used within an aside tag to create a callout box for additional information.

```html
<aside class="notable">
    <h4>Joining a Secret Society</h4>
    <p>If the party helps Steve, the thief privately approaches certain members of the group and urges them to join the Secret Society of Stealing.</p>
</aside>
```

![Notable Block](https://raw.githubusercontent.com/foundryvtt/dnd5e/publish-wiki/wiki/images/styles/fvttnotable.png)

## Subfeatures
The `subfeature` class can be used to give sections a hanging indent. The `compact` class can be added to that to removing the extra spaciang between paragraphs.

```html
<p class="subfeature">
  <strong>Temporary Hit Points.</strong> When you assume a Wild Shape form, you gain a number of Temporary Hit Points equal to your Druid level.
</p>

<div class="subfeature compact">
  <p><strong>Weapon Category:</strong> Simple Melee</p>
  <p><strong>Damage on a Hit:</strong> 1d6 Psychic plus the ability modifier used for the attack roll</p>
  <p><strong>Properties:</strong> Finesse, Thrown (range 60/120 feet)</p>
  <p><strong>Mastery:</strong> Vex (you can use this property, and it doesn’t count against the number of properties you can use with Weapon Mastery)</p>
</div>
```

![Subfeature Paragraphs](https://raw.githubusercontent.com/foundryvtt/dnd5e/publish-wiki/wiki/images/styles/subfeature.jpg)

## Habitat & Treasure

The `habitat-treasure` style can be used to apply the styling used in the Monster Manual at the top of a monster's description to indicate what its habitat is and what treasure it provides.

```html
<p class="habitat-treasure">
  <strong>Habitat:</strong> Underdark; <strong>Treasure:</strong> Arcana
</p>
```

![Habitat & Treasure Block and Pull Quote](https://raw.githubusercontent.com/foundryvtt/dnd5e/publish-wiki/wiki/images/styles/habitat-treasure-quote.jpg)

## Pull Quotes

The combination of `quote-lg` class with `float-right` or `float-left` can produce a large pull quote set aside from the text. If the author for a quote is provided, then the `quote-author` class can be used to set it apart from the quote itself.

```html
<aside class="quote-lg float-right">
  <p><q>I don't know half of you half as well as I should like; and I like less than half of you half as well as you deserve.</q></p>
  <p class="quote-author">—Bilbo Baggins, <em>The Fellowship of the Rings</em></p>
</aside>
```
