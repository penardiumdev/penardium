const navLinks = [
    { text: "Home", href: "/" },
    { text: "About Us", href: "/about/" },
    { text: "Contact", href: "/contact/" },
    { text: "Projects", href: "/projects/" },
    { text: "Chat", href: "/chat/" },
    { text: "Partners", href: "/partners/" },
    { text: "Newsletter", href: "/newsletter/" },
    { text: "Important Links", href: "/importantlinks/" },
    { text: "Store", href: "/store/"},
    { text: "Games", href: "/games/"}
];

const nav = document.createElement('nav');

navLinks.forEach(link => {
    const a = document.createElement('a');
    a.textContent = link.text;
    a.href = link.href;
    nav.appendChild(a);
});

document.body.insertBefore(nav, document.body.firstChild);

