import { Code2 } from "lucide-react";

const Footer = () => {
  return (
    <footer className="bg-[hsl(224,71%,4%)] text-white/70 py-12">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 gradient-primary rounded-lg flex items-center justify-center">
              <Code2 className="h-5 w-5 text-white" />
            </div>
            <span className="text-xl font-bold text-white">Interview Ace</span>
          </div>
          <p className="text-sm">&copy; {new Date().getFullYear()} Interview Ace. AI-Powered Interview Preparation.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
