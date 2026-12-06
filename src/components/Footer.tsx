function Footer() {
    const year = new Date().getFullYear();

    return (
        <footer className="footer">
            <div className="footer-inner">
                <div className="footer-bottom">
                    <p className="footer-copyright">
                        &copy; {year} OmniLink. All rights reserved.
                    </p>
                </div>
            </div>
        </footer>
    );
}

export default Footer;
