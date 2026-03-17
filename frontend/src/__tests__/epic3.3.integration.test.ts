/**
 * Epic 3.3 Integration Test
 * 测试辩论时间轴组件的集成
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DebateTimeline, DebateRound, RebuttalData } from '../components/DebateTimeline';
import { DebateControls, DebateMode } from '../components/DebateControls';
import { RebuttalCard } from '../components/RebuttalCard';

// Mock data
const mockRebuttal: RebuttalData = {
  id: 'rebuttal-1',
  modelId: 'gpt-4',
  targetModelId: 'claude-3-opus',
  quotedText: '我认为这个方案是最优的',
  rebuttalContent: '**我不同意**。这个方案存在以下问题：\n\n1. 性能开销过大\n2. 可维护性差\n3. 扩展性不足',
  timestamp: Date.now()
};

const mockRound: DebateRound = {
  roundNumber: 1,
  timestamp: Date.now(),
  rebuttals: [mockRebuttal]
};

describe('Epic 3.3: Debate Timeline Integration', () => {
  describe('RebuttalCard', () => {
    it('should render rebuttal card with correct content', () => {
      render(<RebuttalCard rebuttal={mockRebuttal} />);

      // 检查反驳者信息
      expect(screen.getByText(/GPT-4/i)).toBeInTheDocument();
      expect(screen.getByText(/反驳/i)).toBeInTheDocument();

      // 检查引用内容
      expect(screen.getByText(mockRebuttal.quotedText)).toBeInTheDocument();

      // 检查反驳内容
      expect(screen.getByText(/我不同意/i)).toBeInTheDocument();
    });

    it('should toggle expand/collapse', () => {
      render(<RebuttalCard rebuttal={mockRebuttal} />);

      const toggleButton = screen.getByLabelText(/折叠|展开/i);

      // 初始状态应该是展开的
      expect(screen.getByText(mockRebuttal.quotedText)).toBeVisible();

      // 点击折叠
      fireEvent.click(toggleButton);

      // 内容应该被隐藏
      waitFor(() => {
        expect(screen.queryByText(mockRebuttal.quotedText)).not.toBeVisible();
      });
    });

    it('should apply correct theme colors', () => {
      const { container } = render(
        <RebuttalCard rebuttal={mockRebuttal} themeMode="dark" />
      );

      // 检查深色主题样式
      const card = container.firstChild as HTMLElement;
      expect(card).toHaveClass('bg-gray-800');
    });
  });

  describe('DebateTimeline', () => {
    it('should render empty state when no rounds', () => {
      render(<DebateTimeline rounds={[]} />);

      expect(screen.getByText(/暂无辩论记录/i)).toBeInTheDocument();
    });

    it('should render all debate rounds', () => {
      const rounds: DebateRound[] = [
        { ...mockRound, roundNumber: 1 },
        { ...mockRound, roundNumber: 2 },
        { ...mockRound, roundNumber: 3 }
      ];

      render(<DebateTimeline rounds={rounds} />);

      expect(screen.getByText(/第 1 轮辩论/i)).toBeInTheDocument();
      expect(screen.getByText(/第 2 轮辩论/i)).toBeInTheDocument();
      expect(screen.getByText(/第 3 轮辩论/i)).toBeInTheDocument();
    });

    it('should show expand/collapse controls when rounds exceed maxVisibleRounds', () => {
      const rounds: DebateRound[] = Array.from({ length: 5 }, (_, i) => ({
        ...mockRound,
        roundNumber: i + 1
      }));

      render(<DebateTimeline rounds={rounds} maxVisibleRounds={3} />);

      expect(screen.getByText(/共 5 轮辩论/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/展开所有轮次/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/折叠历史轮次/i)).toBeInTheDocument();
    });

    it('should expand all rounds when clicking expand button', () => {
      const rounds: DebateRound[] = Array.from({ length: 5 }, (_, i) => ({
        ...mockRound,
        roundNumber: i + 1
      }));

      render(<DebateTimeline rounds={rounds} maxVisibleRounds={2} />);

      const expandButton = screen.getByLabelText(/展开所有轮次/i);
      fireEvent.click(expandButton);

      // 所有轮次应该可见
      rounds.forEach((round) => {
        expect(screen.getByText(`第 ${round.roundNumber} 轮辩论`)).toBeInTheDocument();
      });
    });
  });

  describe('DebateControls', () => {
    const mockStartDebate = vi.fn();
    const mockStopDebate = vi.fn();

    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('should show start debate button when conditions are met', () => {
      // Mock StreamState to return completed models
      vi.mock('../stores/streamState', () => ({
        useStreamState: vi.fn((selector) =>
          selector({
            systemState: 'multi_gen',
            getCompletedModels: () => [{ modelId: 'gpt-4' }, { modelId: 'claude-3-opus' }]
          })
        )
      }));

      render(
        <DebateControls
          onStartDebate={mockStartDebate}
          onStopDebate={mockStopDebate}
          isDebating={false}
        />
      );

      expect(screen.getByText(/开启辩论/i)).toBeInTheDocument();
    });

    it('should show mode selector when clicking start button', () => {
      render(
        <DebateControls
          onStartDebate={mockStartDebate}
          onStopDebate={mockStopDebate}
          isDebating={false}
        />
      );

      const startButton = screen.getByText(/开启辩论/i);
      fireEvent.click(startButton);

      expect(screen.getByText(/辩论模式/i)).toBeInTheDocument();
      expect(screen.getByText(/顺序流/i)).toBeInTheDocument();
      expect(screen.getByText(/并发流/i)).toBeInTheDocument();
    });

    it('should call onStartDebate with correct parameters', async () => {
      render(
        <DebateControls
          onStartDebate={mockStartDebate}
          onStopDebate={mockStopDebate}
          isDebating={false}
        />
      );

      // 打开模式选择器
      const startButton = screen.getByText(/开启辩论/i);
      fireEvent.click(startButton);

      // 选择并发流模式
      const concurrentButton = screen.getByText(/并发流/i);
      fireEvent.click(concurrentButton);

      // 设置轮次为 5
      const slider = screen.getByLabelText(/最大轮次/i);
      fireEvent.change(slider, { target: { value: '5' } });

      // 确认开启
      const confirmButton = screen.getByText(/确认开启/i);
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(mockStartDebate).toHaveBeenCalledWith('concurrent', 5);
      });
    });

    it('should show stop button when debating', () => {
      render(
        <DebateControls
          onStartDebate={mockStartDebate}
          onStopDebate={mockStopDebate}
          isDebating={true}
          currentRound={2}
          maxRounds={5}
        />
      );

      expect(screen.getByText(/停止辩论/i)).toBeInTheDocument();
      expect(screen.getByText(/辩论进行中/i)).toBeInTheDocument();
      expect(screen.getByText(/2 \/ 5/i)).toBeInTheDocument();
    });

    it('should call onStopDebate immediately when clicking stop button', async () => {
      render(
        <DebateControls
          onStartDebate={mockStartDebate}
          onStopDebate={mockStopDebate}
          isDebating={true}
        />
      );

      const stopButton = screen.getByText(/停止辩论/i);
      const startTime = Date.now();

      fireEvent.click(stopButton);

      await waitFor(() => {
        expect(mockStopDebate).toHaveBeenCalled();
      });

      const endTime = Date.now();
      const responseTime = endTime - startTime;

      // 验证响应时间 < 500ms（关键约束）
      expect(responseTime).toBeLessThan(500);
    });

    it('should show progress bar during debate', () => {
      render(
        <DebateControls
          onStartDebate={mockStartDebate}
          onStopDebate={mockStopDebate}
          isDebating={true}
          currentRound={3}
          maxRounds={5}
        />
      );

      // 检查进度条存在
      const progressBar = screen.getByRole('toolbar').querySelector('.h-2');
      expect(progressBar).toBeInTheDocument();
    });
  });

  describe('Integration: Complete Debate Flow', () => {
    it('should handle complete debate lifecycle', async () => {
      const mockStartDebate = vi.fn();
      const mockStopDebate = vi.fn();
      const [rounds, setRounds] = React.useState<DebateRound[]>([]);
      const [isDebating, setIsDebating] = React.useState(false);

      const TestComponent = () => (
        <div>
          <DebateControls
            onStartDebate={(mode, maxRounds) => {
              mockStartDebate(mode, maxRounds);
              setIsDebating(true);
            }}
            onStopDebate={() => {
              mockStopDebate();
              setIsDebating(false);
            }}
            isDebating={isDebating}
          />
          <DebateTimeline rounds={rounds} />
        </div>
      );

      render(<TestComponent />);

      // 1. 初始状态：无辩论记录
      expect(screen.getByText(/暂无辩论记录/i)).toBeInTheDocument();

      // 2. 开启辩论
      const startButton = screen.getByText(/开启辩论/i);
      fireEvent.click(startButton);

      const confirmButton = screen.getByText(/确认开启/i);
      fireEvent.click(confirmButton);

      await waitFor(() => {
        expect(mockStartDebate).toHaveBeenCalled();
      });

      // 3. 模拟添加辩论轮次
      setRounds([mockRound]);

      await waitFor(() => {
        expect(screen.getByText(/第 1 轮辩论/i)).toBeInTheDocument();
      });

      // 4. 停止辩论
      const stopButton = screen.getByText(/停止辩论/i);
      fireEvent.click(stopButton);

      await waitFor(() => {
        expect(mockStopDebate).toHaveBeenCalled();
      });
    });
  });
});
