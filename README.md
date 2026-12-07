# Jupyter's main website

This is the source to [Jupyter.org](https://jupyter.org/).


## Where the site is hosted

There are two ways that this site is built:

- **Pull Request previews** are built with [Netlify](https://netlify.com), a hosting service for static websites. See the section below for more information.
- **Hosting for jupyter.org** is done via [GitHub Pages](https://pages.github.com/). GitHub will automatically use Jekyll to build the HTML for this site and host it at `jupyter.github.io`, which connects with [jupyter.org](https://jupyter.org).

## Preview changes in a Pull Request

Netlify will automatically build a preview of the website in an open Pull Request. To see this, click on the **`Show all checks`** button just above the comment box in the Pull Request window. Then click on the **`details`** link on the **`deploy/netlify`** row to see a preview of the built site.

Here's an image of this box on a GitHub PR page:

![Netlify Preview Button](.github/images/netlify-preview.png)

## Site-wide announcement banner

The file [`_includes/banner.html`](_includes/banner.html) controls an
announcement banner that is shown at the top of jupyter.org **and** at the top
of Jupyter documentation sites that subscribe to it (see below). At build time
the content is embedded into every jupyter.org page and also published at
<https://jupyter.org/assets/banner.html> for documentation sites.

- **To show a banner**: open a PR that puts a short HTML fragment in
  `_includes/banner.html`, for example:

  ```html
  <p>
    <a href="https://example.org/survey" target="_blank" rel="noopener noreferrer">
      Take the short Jupyter User Survey
    </a> to give feedback on how to improve Jupyter.
  </p>
  ```

- **To remove the banner**: open a PR that empties `_includes/banner.html`
  (empty the file, but do not delete it — the site build references it).

Notes:

- Keep the fragment to plain content (text and links). Each site provides its
  own banner container and styling: jupyter.org styles it with the
  `.global-banner` component, and documentation sites style it with their
  theme's announcement banner.
- On jupyter.org the banner can be dismissed. A dismissal remembers a normalized
  text of the most recent dismissal, so publishing a banner with different text
  shows the banner again. Since the text is normalized, though, just changing an
  html link without changing the text will not show the banner again.

### Subscribing a documentation site to the banner

Documentation sites using the pydata-sphinx-theme, which has an [announcements](https://pydata-sphinx-theme.readthedocs.io/en/stable/user_guide/announcements.html) feature, can subscribe by including the following code in their `conf.py`:

```python
html_theme_options = {
    # Default: show the shared Jupyter announcement banner; content is managed
    # at https://github.com/jupyter/jupyter.github.io (assets/banner.html).
    "announcement": "https://jupyter.org/assets/banner.html",
}
```

## Latest blog posts on the homepage

Under the jumbotron, the homepage shows the three newest posts from the
[Jupyter blog](https://blog.jupyter.org) under a heading that links to the blog
(`_includes/blog-latest.html`, configured by `blog:` in `index.html`'s
front matter). The posts are read in the browser from
<https://blog.jupyter.org/latest.json>, a short list of the newest posts
that the blog writes each time it is deployed.

## Security status

<https://jupyter.org/security/status> (`security-status.html`) shows results of the
[Jupyter Security Inventory](https://github.com/jupyter/security-inventory), read in the browser from the JSON it
publishes each day. The labels are in the page. To add another of its
topics, copy the `<section>` of an existing one and add a tab for it.

## Web analytics

We are using [Plausible.io](https://plausible.io/) for web analytics. We are also experimenting with using the Scientific Python's hosted Plausible instance (see https://github.com/jupyter/jupyter.github.io/pull/902). Two different Plausible scripts cannot share a page, so only the plausible.io script is loaded and we send a copy of events to the Scientific Python instance. It seems that engagement events (scroll depth, time on page) are not copied to the Scientific Python tracker.

* [Plausible metrics dashboard](https://plausible.io/jupyter.org/) 
* [Scientific Python metrics dashboard](https://views.scientific-python.org/jupyter.org)

## Build the site locally

See the sections below for a few ways to build the site locally.

The site is built with Jekyll, see [the Jekyll website](https://jekyllrb.com/) for how to customize the build process.

### Build the site with pixi

The easiest way to build the site locally is with [pixi](https://pixi.sh). The repository's `pixi.toml` installs Ruby and the compilers from conda-forge, then installs the site's Ruby gems with Bundler. Everything is kept inside the repository's `.pixi/` folder, so nothing is installed globally.

1. **[Install pixi](https://pixi.sh/latest/#installation)**.
2. **Clone this repository**.

   ```console
   $ git clone https://github.com/jupyter/jupyter.github.io
   $ cd jupyter.github.io
   ```
3. **Build and serve the site**.

   ```console
   $ pixi run serve
   ```

   The first run takes a few minutes to download the environment and install the gems. Later runs start quickly.

**When the build is finished, go to `localhost:4000`**. The preview reloads automatically when you change a file. To stop the server, press **`Ctrl`**-`C`.

Other tasks:

- `pixi run build` builds the site into `_site/` without starting a server.
- `pixi run install` reinstalls the gems, for example after changing `Gemfile`. `serve` and `build` run this automatically.

To start over with a clean environment, delete the `.pixi/` folder.

### Build the site automatically with `nox`

Another way to build the site locally is by using the [`nox` command line tool](https://nox.thea.codes/). This tool makes it easy to automate commands in a repository, and we have included a `build` command to quickly install the dependencies and build the site.

To build and preview the site locally, follow these steps:

1. **Clone this repository**.
   
   ```console
   $ git clone https://github.com/jupyter/jupyter.github.io
   $ cd jupyter.github.io
   ```
2. **Install `nox`**

   ```console
   $ pip install nox
   ```
3. **Run the `build` command**
   
   ```console
   $ nox -s build-live
   ```

This will install the needed dependencies in a virtual environment using [the `conda` package manager](https://docs.conda.io/en/latest/). 

**When the build is finished, go to `localhost:4000`**. When Jekyll finishes building your site, it will open a port on your computer and serve the website there so that you may preview it.

**You can make changes and watch the preview auto-update**. When you make changes to the website, they will automatically be updated in your preview in the browser.

To stop serving the website, press **`Ctrl`**-`C` in your terminal

### Build the site manually

To build the site manually, you'll need Ruby, Jekyll, and the packages that Jekyll uses to build the site (these are defined in `Gemfile`).

Follow these steps:

1. **Install Jekyll**. You have two options:
   - [Follow the Jekyll installation instructions](https://jekyllrb.com/docs/#instructions). These steps will guide you through installing Ruby and Jekyll locally.
   - Use [the anaconda distribution](https://conda.io) and [conda-forge](https://conda-forge.org/).

     First [install miniconda](https://conda.io/miniconda.html), then run the following command:

     ```console
     $ conda install -c conda-forge ruby c-compiler compilers cxx-compiler
     ```

     Finally install Jekyll and Bundler, which will let you install the site's dependencies:

     ```console
     $ gem install jekyll bundler
     ```
2. **Install the site's build dependencies**. These are specified in `Gemfile`.
   
   ```console
   $ bundle install
   ```

   This step might take a few moments as it must download and install a number of local extensions. It will create a local file called `Gemfile.lock`. These are the "frozen" dependencies and their version numbers needed to build the site.

3. **Build the site locally**.
   
   ```console
   $ bundle exec jekyll serve liveserve
   ```

   This will build the site's HTML and open a server at `localhost:4000` for you to preview the site.

## Structure of this website

Most pages are located at the place where their URL is, nothing fancy. Some are written in HTML. Others are written in Markdown. The homepage is in `index.html. The about page is in `about.md`.

## Create a new page

Create `my_page.html` (will have url `https://jupyter.org/my_page.html`)
or `my_page/index.html` (will have url `https://jupyter.org/my_page/`), start with the following:

```
---
layout: default
title: My Page
---

write some html here (consider you are already inside `<body></body>`)
```

You cannot do it yet with .md file, but you will be able soon.

Add commit (and don't forget to add to `_data/nav.yml`).

## Site quirks and tips

### SCSS variables

Shortcuts with colors and other common variables can be found in `_sass/settings`. They can be used in SCSS files.

```scss
@import "settings/colors"

a {
    color: $orange;
}
```

### Minifying images

We recommend minifying images whenever adding them to this website. This helps keep the page load times of our website down. There are many minifying services out there, but [the `squoosh.app` service](https://squoosh.app/) is a lightweight and easy-to-use option.

### Lazy loading of images

The Jupyter website uses [lazy loading of images](https://web.dev/browser-level-image-lazy-loading/). In general, images that are "below the fold" (below the browser window on page load) for laptop-sized screen sizes are encouraged to be configured for "lazy loading".

Add lazy loading to an image by adding a `loading="lazy"` configuration to the `<img>` element. For example:

```html
<img class="my-class" src="my/src.png" loading="lazy" />
```

For images that are "above the fold" (that will be seen by users immediately after page load), use "eager" loading to make sure they are loaded immediately. For example:

```html
<img class="my-class" src="my/src.png" loading="eager" />
```

### Automated quality checks

A workflow on GitHub Actions is run at every push and for every pull request to ensure basic integrity of the website:
- [validating](https://validator.w3.org/docs/help.html#validation_basics) the structure of the HTML using [Nu validator](https://validator.github.io/validator/) to ensure compliance with HTML standards
- checking linked URLs for errors (including expired certificates)
- running [Lighthouse](https://github.com/GoogleChrome/lighthouse) audits to ensure performance, accessibility, SEO optimization and best practices

If pre-defined quality targets are not met, the jobs will fail.
Click on "Details" link for the failing job to see what caused the failure.

The detailed results will be available in the logs (which are only shown to users logged in on GitHub),
including links to full Lighthouse reports on public temporary storage (the links will expire after 7 days).
